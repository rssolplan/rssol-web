//https://connecti.store/swagger-ui/index.html#/
import api from "./Api.js";
import { getSessionVersion, invalidateStoreSession } from "./session.js";

//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
//알바생
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

//알바생 마이페이지 내 정보 조회
export const getStaffProfile = async () => {
  try {
    const response = await api.get("mypage/staff/profile");
    return response.data;
  } catch (error) {
    console.error("알바생 마이페이지 내 정보 조회 실패:", error?.response?.status ?? "unknown");
    throw error;
  }
};

//알바생 마이페이지 내 정보 수정
export const updateStaffProfile = async (
  username,
  phoneNumber,
  bankId,
  accountNumber,
  expectedStoreId,
) => {
  try {
    const response = await api.put("mypage/staff/profile", {
      expectedStoreId,
      username,
      phoneNumber,
      bankId,
      accountNumber,
    });
    return response.data;
  } catch (error) {
    console.error("알바생 마이페이지 내 정보 수정 실패:", error?.response?.status ?? "unknown");
    throw error;
  }
};

//알바생 전체 가게 조회
export const getStaffStoreList = async () => {
  try {
    const response = await api.get("mypage/staff/stores");
    return response.data;
  } catch (error) {
    console.error("알바생 전체 가게 조회 실패:", error?.response?.status ?? "unknown");
    throw error;
  }
};

// Only re-read after an ambiguous write. Never repeat a membership mutation automatically.
const mayHaveCommitted = (error, version) =>
  version === getSessionVersion() && !error.__CANCEL__ &&
  (!error.response || error.response.status >= 500);

async function removeMembership(path, storeId, listStores) {
  const version = getSessionVersion();
  try {
    await api.delete(path);
  } catch (error) {
    if (!mayHaveCommitted(error, version)) throw error;
    const memberships = await listStores();
    if (memberships.some(store => store.storeId === storeId)) throw error;
  }
  invalidateStoreSession();
}

//알바생 가게 추가
export const addStaffStore = async (storeCode, hireDate) => {
  const version = getSessionVersion();
  try {
    const response = await api.post("mypage/staff/stores", {
      storeCode,
      hireDate,
    });
    return response.data;
  } catch (error) {
    if (mayHaveCommitted(error, version)) {
      const stores = await getStaffStoreList();
      const joined = stores.find(store => store.storeCode === storeCode);
      if (joined) return joined;
    }
    throw error;
  }
};

//알바생 가게 삭제
export const deleteStaffStore = storeId =>
  removeMembership(`mypage/staff/stores/${storeId}`, storeId, getStaffStoreList);

//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
//사장님
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

//사장님 마이페이지 내 정보 조회
export const getOwnerProfile = async () => {
  try {
    const response = await api.get("mypage/owner/profile");
    return response.data;
  } catch (error) {
    console.error("사장님 마이페이지 내 정보 조회 실패:", error?.response?.status ?? "unknown");
    throw error;
  }
};

//사장님 마이페이지 내 정보 수정
export const updateOwnerProfile = async (
  username,
  email,
  businessRegistrationNumber,
  expectedStoreId,
) => {
  try {
    const response = await api.put("mypage/owner/profile", {
      expectedStoreId,
      username,
      email,
      businessRegistrationNumber,
    });
    return response.data;
  } catch (error) {
    console.error("사장님 마이페이지 내 정보 수정 실패:", error?.response?.status ?? "unknown");
    throw error;
  }
};

//사장님 마이페이지 내 가게 조회
export const getOwnerStore = async () => {
  try {
    const response = await api.get("mypage/owner/store");
    return response.data;
  } catch (error) {
    console.error("사장님 마이페이지 내 가게 조회 실패:", error?.response?.status ?? "unknown");
    throw error;
  }
};

//사장님 마이페이지 내 가게 수정
export const updateOwnerStore = async (name, address, phoneNumber, expectedStoreId) => {
  try {
    const response = await api.put("mypage/owner/store", {
      expectedStoreId,
      name,
      address,
      phoneNumber,
    });
    return response.data;
  } catch (error) {
    console.error("사장님 마이페이지 내 가게 수정 실패:", error?.response?.status ?? "unknown");
    throw error;
  }
};

//사장님 전체 가게 조회
export const getOwnerStoreList = async () => {
  try {
    const response = await api.get("mypage/owner/stores");
    return response.data;
  } catch (error) {
    console.error("사장님 전체 가게 조회 실패:", error?.response?.status ?? "unknown");
    throw error;
  }
};

//사장님 가게 추가
export const addOwnerStore = async (
  name,
  address,
  phoneNumber,
  businessRegistrationNumber,
  hireDate,
) => {
  try {
    const response = await api.post("mypage/owner/stores", {
      name,
      address,
      phoneNumber,
      businessRegistrationNumber,
      hireDate,
    });
    return response.data;
  } catch (error) {
    console.error("사장님 가게 추가 실패:", error?.response?.status ?? "unknown");
    throw error;
  }
};

//사장님 가게 삭제
export const deleteOwnerStore = storeId =>
  removeMembership(`mypage/owner/stores/${storeId}`, storeId, getOwnerStoreList);

//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
//공통
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

//활성 매장 조회
export const getActiveStore = async () => {
  try {
    const response = await api.get("mypage/active-store");
    return response.data;
  } catch (error) {
    console.error("활성 매장 조회 실패:", error?.response?.status ?? "unknown");
    throw error;
  }
};

//활성 매장 변경
export const changeActiveStore = async (storeId) => {
  const version = getSessionVersion();
  let active;
  try {
    const response = await api.patch(`mypage/active-store/${storeId}`);
    active = response.data;
  } catch (error) {
    if (!mayHaveCommitted(error, version)) throw error;
    active = await getActiveStore();
    if (active.storeId !== storeId) throw error;
  }
  invalidateStoreSession();
  return active;
};
