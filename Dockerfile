# Copyright the ContribSutra AI contributors.
# SPDX-License-Identifier: Apache-2.0
# Recipe only. This image is not built or published by the release workflow.
FROM gcr.io/distroless/nodejs22-debian12:nonroot
WORKDIR /app
COPY package.json packages/ /app/
ENTRYPOINT ["/nodejs/bin/node", "/app/packages/cli/index.mjs"]
