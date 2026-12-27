# The official release with the Nexi receipts build laid over it. The fork adds
# no dependencies, so everything else in the image stays the same.
# Keep this version equal to the release the fork is based on.
ARG ACTUAL_VERSION=26.12.0
FROM docker.io/actualbudget/actual-server:${ACTUAL_VERSION}

RUN rm -rf /app/node_modules/@actual-app/web/build
COPY web/ /app/node_modules/@actual-app/web/build/
COPY server/ /app/
