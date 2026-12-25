
# ---- Base: Node 26 slim plus pinned pnpm ----
FROM node:26-bookworm-slim AS base
# Set up environment for pnpm and working directory
# why we set PNPM_HOME and update PATH: to ensure pnpm is available globally and can be used in subsequent steps
ENV PNPM_HOME=/pnpm \
    PATH=$PNPM_HOME:$PATH \
    CI=true
# why npm install -g pnpm: to install a specific version of pnpm globally so that it can be used in subsequent steps
RUN npm install -g pnpm@12.30.1 
# why WORKDIR /app: to set the working directory for subsequent instructions and ensure all files are relative to this directory
WORKDIR /app

# ---- deps: all dependencies (for build and migrations) ----

# what we are doing in base 
# We are setting up the Node environment, installing pnpm globally, and setting the working directory to /app.
# This base image will be used as the foundation for subsequent stages like deps, build, and runtime.
FROM base AS deps
# why COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./: to copy only the dependency-related files first, enabling Docker to cache this layer and avoid reinstalling dependencies if these files haven't changed
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# why RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store: to leverage Docker's build cache for pnpm store, speeding up dependency installation
# what is --mount=type=cache ?
# It is a Docker build feature that allows you to cache certain directories between builds.
# In this case, it caches the pnpm store directory to speed up subsequent dependency installations.
# is it going to install dev dependencies as well? 
# Yes, by default pnpm install installs both dependencies and devDependencies unless specified otherwise.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts
# why --ignore-scripts: to prevent execution of lifecycle scripts during installation, which can speed up the build and avoid potential side effects
# why --frozen-lockfile: to ensure that the exact versions specified in the lockfile are installed, providing consistency across different environments

# ---- build: compile the application to dist/ ----
# why we are copying tsconfig.json and src: to ensure that the TypeScript configuration and source code are available for the build step
# why we run pnpm build: to compile the TypeScript code into JavaScript and output it to the dist/ directory    
# what we are doing in deps: we are installing all the dependencies required for the build and migrations, leveraging Docker's cache to speed up subsequent builds
# what does ./ mean in COPY commands: it refers to the current working directory inside the container, which is set to /app by the WORKDIR instruction. Does it mean copy tsconfig.json to /app? Yes, it does.
# what does ./src mean in COPY commands: it refers to the src directory inside the current working directory in the container, which is /app/src. So COPY src ./src copies the local src directory to /app/src inside the container.
FROM deps AS build 
COPY tsconfig.json ./
COPY src ./src
RUN pnpm build

# ---- prod-deps: production dependencies only ----
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts --prod
# why --prod: to install only the production dependencies, excluding devDependencies, which reduces the image size for the runtime environment. We have already installed all dependencies in the deps stage, so this step ensures that only the necessary production dependencies are included in the final image.


# ---- migrate: one-off job, needs drizzle-kit (dev dependency) ----

# why we are copying drizzle.config.ts, drizzle, and src: to ensure that the migration job has access to the necessary configuration and source code for running the migrations
# we already copied src in the build stage, but we need to copy it again here to ensure the migration job has access to the latest source code
# why USER node: to run the migration job as a non-root user, enhancing security by limiting the permissions of the process inside the container
FROM deps AS migrate
COPY drizzle.config.ts ./
COPY drizzle ./drizzle
COPY src ./src
USER node
CMD ["pnpm", "db:migrate"]


# ---- runtime: the image that serves traffic ----
# can we avoid USER node here? Not really, because we want to run the application as a non-root user for security reasons.
# what we are doing here: we are setting up the runtime image that will serve the application traffic. We copy only the necessary production dependencies and the built application code, set the working directory, and configure the container to run as a non-root user.
FROM node:26-bookworm-slim AS runtime 
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
   CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health/live').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
ENTRYPOINT ["node", "dist/server.js"]