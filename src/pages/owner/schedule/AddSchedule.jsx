import ScheduleWorkspace from "../../schedule/ScheduleWorkspace.jsx";
import { useLocation } from "react-router-dom";

export default function AddSchedule() {
  const { state } = useLocation();
  return <ScheduleWorkspace creationScreen calendarState={state} />;
}
