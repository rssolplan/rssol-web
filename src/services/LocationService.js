import api from "./Api.js";
import { createLocationPreparer, observeBrowserLocation } from "./locationSecurity.js";

export const getStoreLocation = async storeId => (await api.get(`stores/${storeId}/location`)).data;
export const updateStoreLocation = async (storeId, body) => (await api.put(`stores/${storeId}/location`, body)).data;

export const prepareAttendanceLocation = createLocationPreparer({ api,
  observe: () => observeBrowserLocation({ geolocation: navigator.geolocation, secure: window.isSecureContext }) });
