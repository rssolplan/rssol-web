import api from './Api.js';

// Legacy payroll endpoints. Current work-record reports use WorkRecordService.
export const putStaffHourlyWage = async (userStoreId, hourlyWage) => (await api.put(`payroll/store/staff/${userStoreId}/wage`, { hourlyWage })).data;
export const setMinimumWageByPeriod = async (hourlyWage, effectiveFrom, effectiveTo, description = '') => (await api.post('payroll/admin/minimum-wage', { hourlyWage, effectiveFrom, effectiveTo, description })).data;
export const checkPayroll = async (userStoreId, year, month, isPaid) => (await api.patch(`payroll/store/total/${userStoreId}`, null, { params: { year, month, isPaid } })).data;
export const getStoreWage = async () => (await api.get('payroll/store/wages')).data;
export const getTotalWage = async (year, month) => (await api.get('payroll/store/total', { params: { year, month } })).data;
export const getSummaryWage = getTotalWage;
export const getStaffWage = async (userStoreId, year, month) => (await api.get(`payroll/store/staff/${userStoreId}`, { params: { year, month } })).data;
export const getEmployeeWage = async (userStoreId, year, month) => (await api.get(`payroll/store/employee/${userStoreId}`, { params: { year, month } })).data;
export const getMinimumWageByYear = async year => (await api.get('payroll/minimum-wage', { params: { year } })).data;
export const getMinimumWage = async () => (await api.get('payroll/minimum-wage/current')).data;
export const getMyWage = async (year, month) => (await api.get('payroll/me', { params: { year, month } })).data;
export const getMyTotalWage = async (year, month) => (await api.get('payroll/me/total', { params: { year, month } })).data;
