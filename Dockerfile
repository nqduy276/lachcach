# Dựng và chạy cửa hàng ở chế độ bán thật. Máy chủ chỉ dùng mô-đun có sẵn của Node nên ảnh chạy không cần node_modules.
#   docker build -t lach-tach .
#   docker run -p 8787:8787 -v lachtach-data:/data -e ADMIN_PASSWORD='mật khẩu dài ít nhất 12 ký tự' lach-tach
# Dữ liệu (cơ sở dữ liệu và bản sao lưu hằng ngày) nằm trong /data: nhớ gắn ổ đĩa bền vào đó.

FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:24-slim
ENV NODE_ENV=production \
    STORE_MODE=live \
    PORT=8787 \
    DB_PATH=/data/lachtach.db
WORKDIR /app
COPY package.json ./
COPY backend ./backend
COPY database ./database
COPY shared ./shared
COPY --from=build /app/dist ./dist
RUN mkdir -p /data && chown -R node:node /data
USER node
VOLUME /data
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "backend/server.js"]
