import {defineCliConfig} from 'sanity/cli'

export default defineCliConfig({
  api: {
    projectId: '0udv7977',
    dataset: 'production',
  },
  // Studio publié sur https://plumesdesons.sanity.studio (npm run deploy)
  studioHost: 'plumesdesons',
  deployment: {
    appId: 'qjl3a4f2s6v9ufb0bap5twpm',
  },
})
