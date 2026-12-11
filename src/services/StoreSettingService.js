import api from "./Api.js";

export const getActiveStoreSettings = async (expectedStoreId) => {
  const { data } = await api.get("store-settings", { params: { expectedStoreId } });
  return data;
};

export const getStoreSettings = getActiveStoreSettings;

export const updateActiveStoreSettings = async (settingData, expectedStoreId) => {
  const { data } = await api.patch("store-settings", settingData, { params: { expectedStoreId } });
  return data;
};
