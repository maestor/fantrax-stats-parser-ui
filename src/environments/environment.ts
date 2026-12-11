declare const FFHL_DEV_API_URL: string | undefined;

export const environment = {
  production: false,
  apiUrl: typeof FFHL_DEV_API_URL === 'string' ? FFHL_DEV_API_URL : 'http://localhost:3000',
};
