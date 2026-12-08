import {environment} from '../environments/environment';

/** True when the API-backed demo modes can be used (local json-server via ?api=json-server, or the in-browser API). */
export const jsonServerEnabled = environment.browserApi
  || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('api') === 'json-server');
