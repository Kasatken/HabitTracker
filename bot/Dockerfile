FROM golang:1.26-alpine AS build
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /bot .

# В образе только сам бот и список доверенных сертификатов.
FROM scratch
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=build /bot /bot
ENV GOMEMLIMIT=24MiB
USER 65534
ENTRYPOINT ["/bot"]
