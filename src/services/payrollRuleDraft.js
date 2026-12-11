import { validPlanDate } from './schedulePlanDraft.js';

export const payrollWeekdays = [['MONDAY', '월'], ['TUESDAY', '화'], ['WEDNESDAY', '수'], ['THURSDAY', '목'], ['FRIDAY', '금'], ['SATURDAY', '토'], ['SUNDAY', '일']];
export const emptyPayrollRules = () => ({ fiveOrMoreEmployees: null, holidayDatesConfirmed: null, holidayDates: [], breaksConfirmed: null, breaks: [], contracts: [], deduction: { method: 'UNCONFIGURED', rateBasisPoints: null } });
export const emptyPayrollContract = memberId => ({ memberId, employmentType: null, weeklyContractMinutes: null, weeklyContractDays: null, dailyContractMinutes: {}, weekStartsOn: null, weeklyHolidayDay: null, baseWageIsOrdinaryWage: null, fourWeekAverageContractMinutes: null, normalWeeklyContractDays: null, weeks: [] });
export const triStateValue = value => value == null ? '' : String(value);
export const readTriState = value => value === '' ? null : value === 'true';
export function optionalRuleInteger(value, label, min, max) {
  if (value == null || String(value).trim() === '') return null;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) throw new Error(`${label}을 ${min}~${max}의 정수로 입력해 주세요.`);
  return number;
}
export function percentageBasisPoints(value) {
  if (value == null || String(value).trim() === '') return null;
  const text = String(value).trim(); if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error('공제 비율은 소수 둘째 자리까지 입력해 주세요.');
  const [whole, fraction = ''] = text.split('.'), points = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (points > 10000) throw new Error('공제 비율은 0~100%로 입력해 주세요.'); return points;
}
const localTime = value => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value || '') || !validPlanDate(value.slice(0, 10))) throw new Error('예정 휴게의 시작·종료 날짜와 시각을 입력해 주세요.');
  const full = value.length === 16 ? `${value}:00` : value;
  if (Number(full.slice(11, 13)) > 23 || Number(full.slice(14, 16)) > 59 || Number(full.slice(17, 19)) > 59) throw new Error('예정 휴게 시각을 확인해 주세요.'); return full;
};
export function payrollRulePayload(draft, paymentDay) {
  const settings = draft || emptyPayrollRules();
  const holidays = (settings.holidayDates || []).filter(Boolean);
  if (holidays.some(date => !validPlanDate(date))) throw new Error('휴일 날짜를 YYYY-MM-DD 형식으로 입력해 주세요.');
  const breaks = (settings.breaks || []).map(row => {
    const workShiftId = optionalRuleInteger(row.workShiftId, '휴게 대상 근무', 1, Number.MAX_SAFE_INTEGER), startDatetime = localTime(row.startDatetime), endDatetime = localTime(row.endDatetime);
    if (!workShiftId || endDatetime <= startDatetime) throw new Error('휴게 대상 근무와 시작·종료 순서를 확인해 주세요.'); return { workShiftId, startDatetime, endDatetime };
  });
  const contracts = (settings.contracts || []).map(contract => ({ ...contract,
    weeklyContractMinutes: optionalRuleInteger(contract.weeklyContractMinutes, '주 계약시간(분)', 0, 2400), weeklyContractDays: optionalRuleInteger(contract.weeklyContractDays, '주 계약일수', 1, 7),
    fourWeekAverageContractMinutes: optionalRuleInteger(contract.fourWeekAverageContractMinutes, '4주 평균 주 계약시간(분)', 0, 2400), normalWeeklyContractDays: optionalRuleInteger(contract.normalWeeklyContractDays, '비교 기준 주 근무일수', 1, 7),
    dailyContractMinutes: Object.fromEntries(payrollWeekdays.map(([day]) => [day, optionalRuleInteger(contract.dailyContractMinutes?.[day], `${day} 계약시간(분)`, 0, 480)]).filter(([, minutes]) => minutes != null)),
    weeks: (contract.weeks || []).map(week => { if (!validPlanDate(week.weekStart)) throw new Error('주별 확인의 시작 날짜를 입력해 주세요.'); return { ...week }; }),
  }));
  return { paymentDay: optionalRuleInteger(paymentDay, '지급일 표시', 1, 31), settings: { ...settings, holidayDates: [...new Set(holidays)].sort(), breaks, contracts,
    deduction: { method: settings.deduction?.method || 'UNCONFIGURED', rateBasisPoints: settings.deduction?.method === 'PERCENTAGE' ? optionalRuleInteger(settings.deduction.rateBasisPoints, '공제 비율', 0, 10000) : null } } };
}
