const DATE = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_TIME = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

export function validPlanDate(value) {
  if (typeof value !== 'string' || !DATE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0); date.setUTCFullYear(year, month - 1, day);
  return year >= 1 && date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function normalizePlanTime(value) {
  const match = typeof value === 'string' && value.match(LOCAL_TIME);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59 || Number(match[3] || 0) > 59)
    throw new Error('시각을 확인해 주세요.');
  return `${match[1]}:${match[2]}:${match[3] || '00'}`;
}

// Keep the server's local date/time. No browser-zone or UTC conversion is used.
export function normalizePlanDateTime(value) {
  if (typeof value !== 'string') throw new Error('날짜와 시각을 확인해 주세요.');
  const [date, time, ...extra] = value.split('T');
  if (extra.length || !validPlanDate(date)) throw new Error('날짜와 시각을 확인해 주세요.');
  return `${date}T${normalizePlanTime(time)}`;
}

export function buildPlanAvailability(blocks) {
  const normalized = blocks.map(block => ({
    startDatetime: normalizePlanDateTime(block.startDatetime),
    endDatetime: normalizePlanDateTime(block.endDatetime),
  })).sort((a, b) => a.startDatetime.localeCompare(b.startDatetime));
  for (let index = 0; index < normalized.length; index++) {
    const block = normalized[index];
    if (block.endDatetime <= block.startDatetime)
      throw new Error('종료 날짜·시각은 시작보다 뒤여야 합니다. 야간 근무는 다음 날 종료로 입력해 주세요.');
    if (index && block.startDatetime < normalized[index - 1].endDatetime)
      throw new Error('가능시간 구간이 겹칩니다. 중복 구간을 정리해 주세요.');
  }
  return normalized;
}

export function getPartTimeLabel(index) {
  return ['오픈', '미들', '마감'][index] || `구간 ${index + 1}`;
}

function requestTimeValue(value) {
  return typeof value === 'string' ? value.replace(/^(\d{2}:\d{2}):00$/, '$1') : '';
}

export function requestSegmentsFor(settings) {
  const useParts = settings?.useSegments && settings.segments?.length;
  const source = useParts ? settings.segments : [{ startTime: settings?.openTime, endTime: settings?.closeTime }];
  return source.map(({ startTime, endTime }, index) => ({
    ...(useParts ? { label: getPartTimeLabel(index) } : {}),
    startTime: requestTimeValue(startTime),
    endTime: requestTimeValue(endTime),
    requiredStaff: '',
  }));
}

export function buildPlanSegments(segments) {
  if (!Array.isArray(segments) || !segments.length) throw new Error('필요한 근무 시간대를 한 개 이상 입력해 주세요.');
  const normalized = segments.map(segment => {
    const requiredStaff = Number(segment.requiredStaff);
    if (String(segment.requiredStaff).trim() === '' || !Number.isInteger(requiredStaff) || requiredStaff < 0 || requiredStaff > 50)
      throw new Error('시간대별 필요 인원을 0~50명의 정수로 입력해 주세요.');
    const startTime = normalizePlanTime(segment.startTime), endTime = normalizePlanTime(segment.endTime);
    if (startTime === endTime) throw new Error('시간대의 시작과 종료가 같을 수 없습니다.');
    return { startTime, endTime, requiredStaff };
  });
  if (!normalized.some(segment => segment.requiredStaff > 0)) throw new Error('필요 인원이 1명 이상인 시간대가 한 개 이상 필요합니다.');
  return normalized;
}

export function weeklyHoursToMinutes(value) {
  const hours = Number(value);
  const minutes = Math.round(hours * 60);
  if (String(value ?? '').trim() === '' || !Number.isSafeInteger(minutes) ||
      hours !== minutes / 60 || minutes < 0 || minutes > 7 * 24 * 60)
    throw new Error('주간 근무 상한을 0~168시간 이내로 입력해 주세요. 0시간은 배정하지 않는다는 뜻입니다.');
  return minutes;
}

const memberCap = (policy, id) => policy?.weeklyCapMinutesByMember?.[id] ?? policy?.commonWeeklyCapMinutes;
const hoursField = minutes => minutes == null ? '' : String(minutes / 60);

export function weeklyCapFields(policy, roster) {
  const common = policy?.commonWeeklyCapMinutes;
  const hasOverrides = roster.some(({ memberId }) => memberCap(policy, memberId) !== common);
  return {
    capMode: policy && (common == null || hasOverrides) ? 'individual' : 'common',
    commonCap: hoursField(common),
    perCap: Object.fromEntries(roster.map(({ memberId }) => [memberId, hoursField(memberCap(policy, memberId))])),
  };
}

export function buildWeeklyPolicy(editor, roster) {
  if (editor.capMode === 'common')
    return { commonWeeklyCapMinutes: weeklyHoursToMinutes(editor.commonCap), weeklyCapMinutesByMember: {} };
  return {
    commonWeeklyCapMinutes: null,
    weeklyCapMinutesByMember: Object.fromEntries(roster.map(({ memberId }) =>
      [memberId, weeklyHoursToMinutes(editor.perCap[memberId])])),
  };
}

export function weeklyPolicyChanged(editor, saved, roster) {
  if (!saved) return false;
  try {
    const draft = buildWeeklyPolicy(editor, roster);
    if (!roster.length) return draft.commonWeeklyCapMinutes !== saved.commonWeeklyCapMinutes;
    return roster.some(({ memberId }) => memberCap(draft, memberId) !== memberCap(saved, memberId));
  } catch {
    return true;
  }
}

export function planDateTimeLabel(value) {
  return String(value || '').replace('T', ' ').slice(0, 16);
}

export function planConflictMessage(error) {
  if (error?.response?.status === 409)
    return `${error.response.data?.message || '근무표 또는 제출 정보가 변경됐습니다.'} 서버 상태를 다시 불러온 뒤 확인해 주세요.`;
  return error?.response?.data?.message || error?.message || '요청을 확인하지 못했습니다. 서버 상태를 다시 불러와 주세요.';
}
