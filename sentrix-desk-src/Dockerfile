FROM node:22-alpine
ARG VERSION=dev
LABEL org.opencontainers.image.title="Sentrix" org.opencontainers.image.version="$VERSION"
WORKDIR /app
COPY --chown=node:node . .
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
ENV PORT=3000 HOST=0.0.0.0 SENTRIX_DB=/app/data/sentrix.db NODE_ENV=production
EXPOSE 3000
VOLUME /app/data
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
