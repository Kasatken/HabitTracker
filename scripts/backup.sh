#!/bin/sh
# Копии базы: nightly делает их каждую ночь, now прямо сейчас, restore ФАЙЛ возвращает.
set -eu

FOLDER=${BACKUP_FOLDER:-/backups}
KEEP=14
HOUR_UTC=22

dump() {
  mysqldump --no-tablespaces --single-transaction -h "${DATABASE_HOST:-database}" -u tracker tracker
}

encrypt() {
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_KEY
}

decrypt() {
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_KEY -in "$1" | gzip -d
}

make_copy() {
  name="tracker-$(date -u +%F).sql.gz.enc"
  # Сначала во временный файл: оборванная копия не должна заменить хорошую.
  dump > "$FOLDER/.draft.sql"
  gzip -c "$FOLDER/.draft.sql" | encrypt > "$FOLDER/.draft.enc"
  rm "$FOLDER/.draft.sql"

  # Расшифровываем только что сделанное и ищем строку, которой заканчивается целая копия.
  if ! decrypt "$FOLDER/.draft.enc" | tail -n 1 | grep -q 'Dump completed'; then
    rm "$FOLDER/.draft.enc"
    echo "Копия получилась неполной, прежние не тронуты" >&2
    return 1
  fi
  chmod 644 "$FOLDER/.draft.enc"
  mv "$FOLDER/.draft.enc" "$FOLDER/$name"
  # Имена с датой идут по порядку: оставляем самые новые.
  ls "$FOLDER"/tracker-*.sql.gz.enc | sort -r | tail -n "+$((KEEP + 1))" |
    while read -r old; do rm "$old"; done
  echo "Готово: $name"
}

case "${1:-}" in
  now)
    make_copy
    ;;
  nightly)
    while true; do
      seconds=$(( ($(date -u +%s) - HOUR_UTC * 3600) % 86400 ))
      sleep $((86400 - seconds))
      make_copy || true
    done
    ;;
  restore)
    decrypt "$FOLDER/$(basename "$2")" > "$FOLDER/.draft.sql" 2>/dev/null || true
    if ! tail -n 1 "$FOLDER/.draft.sql" | grep -q 'Dump completed'; then
      rm "$FOLDER/.draft.sql"
      echo "Не открывается: другой SECRET_KEY или файл повреждён. База не тронута" >&2
      exit 1
    fi
    mysql -h "${DATABASE_HOST:-database}" -u tracker tracker < "$FOLDER/.draft.sql"
    rm "$FOLDER/.draft.sql"
    echo "База восстановлена из $2"
    ;;
  *)
    echo "Как запускать: backup.sh now | nightly | restore ФАЙЛ" >&2
    exit 1
    ;;
esac
