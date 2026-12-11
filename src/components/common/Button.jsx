function Button({ className = "", onClick, children, disabled = false }) {
  return (
    <button type="button" disabled={disabled}
      className={`!flex !items-center !justify-center w-full h-[32px] rounded-[10px] bg-[#3370FF] text-white font-[400] text-[14px]  hover:!opacity-80 ${className} ${disabled ? "!bg-[#e7eaf3] !cursor-not-allowed" : " bg-[#3370FF] cursor-pointer"}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export default Button;
