FROM node:24-bookworm-slim AS build
WORKDIR /opt/krikbuzz
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json ./
COPY server ./server
COPY shared ./shared
COPY web ./web
COPY test ./test
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM node:24-bookworm-slim
WORKDIR /opt/krikbuzz
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=build /opt/krikbuzz/node_modules ./node_modules
COPY --from=build /opt/krikbuzz/web/dist ./web/dist
COPY server ./server
COPY shared ./shared
COPY package.json tsconfig.json ./
RUN mkdir -p .data && chown node:node .data
USER node
VOLUME ["/opt/krikbuzz/.data"]
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=5s --start-period=45s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(async r=>process.exit(r.ok&&(await r.json()).status==='ok'?0:1)).catch(()=>process.exit(1))"
CMD ["node","--import","tsx","server/main.ts"]
