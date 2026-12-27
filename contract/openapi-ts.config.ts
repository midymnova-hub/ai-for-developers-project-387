import { defineConfig } from '@hey-api/openapi-ts'

export default defineConfig({
  input: './tsp-output/openapi.yaml',
  output: '../frontend/src/sdk',
  plugins: ['@hey-api/typescript', '@hey-api/sdk'],
})
