import api from "./Api.js";

//직원 프로필 조회
export const getEmployeeProfile = async (userStoreId) => {
  try {
    const response = await api.get(
      `administration-staff/employees/${userStoreId}/profile`,
    );
    return response.data;
  } catch (error) {
    console.error("직원 프로필 조회 실패:", error?.response?.status ?? "unknown");
    throw error;
  }
};

// The membership and its historical records remain queryable after resignation.
export async function endEmployeeEmployment(userStoreId) {
  await api.delete(`administration-staff/employees/${userStoreId}/employment`);
}
