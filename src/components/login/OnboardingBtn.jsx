import RolePortrait from "../common/RolePortrait.jsx";
export default function OnboardingBtn({ onClick, children, role, value }) {
  return <button type="button" aria-pressed={role === value} className="role-choice" onClick={() => onClick(value)}>
    <RolePortrait role={value}/>{children}</button>;
}
