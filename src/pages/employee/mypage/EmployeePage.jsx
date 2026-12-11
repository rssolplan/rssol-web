import { useState, useEffect } from "react";
import InfoBox from "../../../components/mypage/InfoBox.jsx";
import UserIcon from "../../../assets/icons/UserIcon.jsx";
import PhoneIcon from "../../../assets/icons/PhoneIcon.jsx";
import FileEditIcon from "../../../assets/icons/FileEditIcon.jsx";
import CoinIcon from "../../../assets/icons/CoinIcon.jsx";
import StoreIcon from "../../../assets/icons/StoreIcon.jsx";
import RolePortrait from "../../../components/common/RolePortrait.jsx";
import Footer from "../../../components/layout/footer/Footer.jsx";
import HomeHeader from "../../../components/home/HomeHeader.jsx";
import HomeSidebar from "../../../components/home/HomeSidebar.jsx";
import BellIcon from "../../../assets/icons/BellIcon.jsx";
import {
  getStaffProfile,
  getStaffStoreList,
  updateStaffProfile,
  getActiveStore,
} from "../../../services/MypageService.js";
import { useNavigate } from "react-router-dom";
import { logout } from "../../../services/AuthService.js";

function EmployeePage() {
  const navigate = useNavigate();
  const [mydata, setMydata] = useState([]);
  const [profile, setProfile] = useState("");
  const [username, setUsername] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeStore, setActiveStore] = useState({ storeId: null, name: "" });

  const buildMydata = (
    name,
    storeName,
    bank,
    phone,
    storeStr,
  ) => [
    {
      icon: <UserIcon className="size-[20px]" />,
      title: "내 이름",
      content: name,
    },
    {
      icon: <StoreIcon className="size-[20px]" filled={false} />,
      title: "등록 매장",
      content: storeName,
    },
    {
      icon: <CoinIcon className="size-[20px]" />,
      title: "은행 계좌번호",
      id: bank?.bankId,
      bankName: bank?.bankName,
      content: bank?.accountNumber || "",
      msg: "계좌번호는 숫자만 입력해주세요.",
      check: checkBank,
    },
    {
      icon: <PhoneIcon className="size-[20px]" />,
      title: "내 전화 번호",
      content: phone,
      msg: "올바른 형식으로 입력해 주세요.",
      check: checkPhone,
    },
    {
      icon: <FileEditIcon className="size-[20px]" />,
      title: "등록 매장 관리",
      content: storeStr,
    },
  ];

  useEffect(() => {
    (async () => {
      try {
        const active = await getActiveStore();
        setActiveStore(active);

        const my = await getStaffProfile();
        setProfile(my.profileImageUrl);
        setUsername(my.username);

        const storeList = await getStaffStoreList();
        let storeStr = storeList.map((store) => store.name).join(", ");
        if (storeStr.length > 10) storeStr = storeStr.slice(0, 10) + "...";

        setMydata(
          buildMydata(
            my.username,
            my.currentStore?.name || active.name,
            my.bankAccount,
            my.phoneNumber || "",
            storeStr,
          ),
        );
      } catch (error) {
        console.error("요청 실패", error?.response?.status ?? "unknown");
        setLoadFailed(true);
      }
    })();
  }, []);

  //내정보수정
  const handleMyDataUpdate = async (updatedData) => {
    const bank = updatedData[2];
    if ((bank.content || bank.id) && (!bank.id || !/^\d+$/.test(bank.content))) {
      throw new Error("은행과 숫자로 된 계좌번호를 모두 입력해주세요.");
    }
    const saved = await updateStaffProfile(
      updatedData[0].content, updatedData[3].content,
      bank.id, bank.id ? bank.content : undefined, activeStore.storeId,
    );
    setMydata(buildMydata(saved.username, saved.currentStore.name, saved.bankAccount,
      saved.phoneNumber || "", updatedData[4].content));
    setUsername(saved.username);
  };

  //전화번호 체크
  const checkPhone = (phone) => {
    return !phone || /^[+0-9() -]{8,24}$/.test(phone);
  };

  //은행계좌번호 체크
  const checkBank = (bank) => {
    return !bank || /^\d+$/.test(bank);
  };

  //로그아웃
  const handleLogout = async () => {
    try {
      await logout();
      alert("로그아웃 되었습니다.");
      navigate("/");
    } catch (error) {
      alert("로그아웃 실패:", error);
      navigate("/");
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-white font-Pretendard">
      <HomeHeader
        storeName={activeStore?.name}
        onMenuClick={() => setSidebarOpen(true)}
        rightIcon={<BellIcon />}
        onRightClick={() => navigate("/employee/notification")}
      />

      <main className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="profile-content">
          <h1>내 정보</h1>
          <section className="profile-hero"><RolePortrait role="employee" photo={profile} />
            <div><span className="role-label">알바생</span><h2>{username || "내 프로필"}</h2><p>{activeStore?.name}</p></div>
          </section>

          {loadFailed && (
            <p role="alert" className="p-5">
              내 정보를 불러오지 못했어요.{" "}
              <button className="underline" onClick={() => window.location.reload()}>다시 시도</button>
            </p>
          )}
          {/* 내 정보 */}
          <InfoBox
            role="employee"
            head="기본 정보"
            myData={mydata}
            onDataUpdate={handleMyDataUpdate}
          />

          {/* 로그아웃 */}
          <div className="flex items-center justify-center py-5">
            <p
              className="text-[12px]/[12px] font-[400] border-b border-black hover:text-[#3370FF] hover:border-[#3370FF] transition-colors duration-100 cursor-pointer"
              onClick={handleLogout}
            >
              로그아웃
            </p>
          </div>
        </div>
      </main>

      <Footer />

      <HomeSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeStore={activeStore}
        setActiveStore={setActiveStore}
        setSidebarOpen={setSidebarOpen}
        role="EMPLOYEE"
      />
    </div>
  );
}

export default EmployeePage;
