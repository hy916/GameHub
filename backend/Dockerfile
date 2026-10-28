# GameHub 后端运行镜像（测试 / 生产通用）
FROM node:20-alpine

WORKDIR /app

# 先拷依赖清单，利用层缓存：改源码不会让依赖重装
COPY package.json package-lock.json ./

# 仅装运行时依赖（去掉 devDependencies 里的 nodemon 等）
RUN npm ci --omit=dev

# 拷贝源码、迁移脚本（node_modules / .env 已被 .dockerignore 排除）
COPY . .

# 以非 root 的 node 用户运行，降低权限风险
RUN chown -R node:node /app
USER node

ENV NODE_ENV=production
EXPOSE 3001

# npm start => node src/index.js（开机自动迁移 + 监听 0.0.0.0:3001）
CMD ["npm", "start"]
