export default function LoginButton({ className, onClick, disabled, icon, children }) {
  return <button type="button" disabled={disabled} className={`oauth-button ${className}`} onClick={onClick}>
    <span aria-hidden="true">{icon}</span>{children}</button>;
}
