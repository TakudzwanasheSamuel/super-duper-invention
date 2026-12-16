export const SITE = {
  name: 'myBudget',
  tagline: 'Your money in USD and ZiG, on your phone.',
  contactEmail: 'takudzwanashesamuel@gmail.com',
  adminEmail: (process.env.ADMIN_EMAIL ?? 'takudzwanashesamuel@gmail.com').toLowerCase(),
  releasesRepo: process.env.GITHUB_RELEASES_REPO ?? 'TakudzwanasheSamuel/mybudget-releases',
  packageName: 'com.mybudget.app',
  pushTopic: 'all',
};
