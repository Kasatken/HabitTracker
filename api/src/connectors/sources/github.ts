import {
  describeParts,
  type FetchDay,
  fetchJson,
  SourceError,
} from '../source.js';

const API = 'https://api.github.com/graphql';
const MAX_REPOSITORIES = 10;

interface Viewer {
  viewer: {
    id: string;
    login: string;
    repositories: {
      nodes: { nameWithOwner: string; pushedAt: string | null }[];
    };
  };
}

interface Repository {
  refs: {
    nodes: { target: { history?: { nodes: { oid: string }[] } } }[];
  } | null;
}

/** Коммиты во всех ветках, где сегодня что-то отправляли, и новые pull request. */
export const fetchGithub: FetchDay = async ({ token }, { start, end }) => {
  const { viewer } = await ask<Viewer>(
    token!,
    `{ viewer { id login repositories(
        first: 50
        orderBy: { field: PUSHED_AT, direction: DESC }
        affiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]
        ownerAffiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]
      ) { nodes { nameWithOwner pushedAt } } } }`,
  );
  const active = viewer.repositories.nodes
    .filter(({ pushedAt }) => pushedAt && new Date(pushedAt) >= start)
    .slice(0, MAX_REPOSITORIES);

  const repositories = active.map(({ nameWithOwner }, index) => {
    const [owner, name] = nameWithOwner.split('/');
    return `r${index}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) {
      refs(refPrefix: "refs/heads/", first: 30, orderBy: { field: TAG_COMMIT_DATE, direction: DESC }) {
        nodes { target { ... on Commit {
          history(first: 100, since: $start, until: $end, author: { id: $author }) { nodes { oid } }
        } } }
      }
    }`;
  });
  // Переменные в запросе без репозиториев лишние, и GitHub на них ругается.
  const query = repositories.length
    ? `query($start: GitTimestamp!, $end: GitTimestamp!, $author: ID!, $pulls: String!) {
        pulls: search(type: ISSUE, query: $pulls) { issueCount }
        ${repositories.join('\n')}
      }`
    : 'query($pulls: String!) { pulls: search(type: ISSUE, query: $pulls) { issueCount } }';
  const range = { start: start.toISOString(), end: end.toISOString() };
  const { pulls, ...found } = await ask<
    { pulls: { issueCount: number } } & Record<string, Repository | null>
  >(token!, query, {
    ...(repositories.length && { ...range, author: viewer.id }),
    pulls: `is:pr author:${viewer.login} created:${range.start}..${range.end}`,
  });

  // Один коммит бывает сразу в нескольких ветках, считаем его один раз.
  const commits = new Map<string, number>();
  active.forEach(({ nameWithOwner }, index) => {
    const branches = (found[`r${index}`] as Repository | null)?.refs?.nodes;
    const ids = (branches ?? []).flatMap(({ target }) =>
      (target.history?.nodes ?? []).map(({ oid }) => oid),
    );
    commits.set(nameWithOwner.split('/')[1]!, new Set(ids).size);
  });
  return [
    {
      metric: 'github.commits',
      value: [...commits.values()].reduce((sum, count) => sum + count, 0),
      details: describeParts(commits),
    },
    { metric: 'github.pulls', value: pulls.issueCount },
  ];
};

async function ask<T>(
  token: string,
  query: string,
  variables: object = {},
): Promise<T> {
  const answer = await fetchJson<{ data?: T; errors?: { message: string }[] }>(
    API,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    },
  );
  if (!answer.data) {
    throw new SourceError(
      `GitHub: ${answer.errors?.[0]?.message ?? 'пустой ответ'}`,
    );
  }
  return answer.data;
}
