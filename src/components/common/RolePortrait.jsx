import { useState } from "react";
import ownerImage from "../../assets/images/mascots/owner.png";
import managerImage from "../../assets/images/mascots/manager.png";
import employeeImage from "../../assets/images/mascots/employee.png";

const portraits = {
  owner: ownerImage,
  manager: managerImage,
  employee: employeeImage,
};
export default function RolePortrait({
  role = "employee",
  photo,
  className = "",
}) {
  const [failedPhoto, setFailedPhoto] = useState(null);
  const custom = Boolean(photo && photo !== failedPhoto);
  return (
    <img
      className={`role-portrait ${custom ? "custom-photo" : ""} ${className}`}
      alt=""
      src={custom ? photo : portraits[role] || employeeImage}
      onError={custom ? () => setFailedPhoto(photo) : undefined}
    />
  );
}
