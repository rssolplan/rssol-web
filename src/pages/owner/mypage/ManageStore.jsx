import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  getOwnerStoreList,
  getActiveStore,
  deleteOwnerStore,
} from "../../../services/MypageService.js";
import TopBar from "../../../components/layout/header/TopBar.jsx";
import StoreCandidateEditor from "../../../components/mypage/StoreCandidateEditor.jsx";
import useOwnerRegistration from "../../../hooks/useOwnerRegistration.js";
import { buildOwnerRegistration, emptyStoreCandidateDraft } from "../../../services/storeCandidateDraft.js";
import StoreItem from "../../../components/mypage/StoreItem.jsx";
import AddIcon from "../../../assets/icons/AddIcon.jsx";
import Modal from "../../../components/common/Modal.jsx";
import Button from "../../../components/common/Button.jsx";
import Toast from "../../../components/common/Toast.jsx";

const registrationNotice = configured => `매장 등록을 확인했습니다.${configured ? "" : " 매장 설정에서 출퇴근 위치를 확인해 주세요."}`;

function ManageStore() {
  const location = useLocation();
  const navigate = useNavigate();
  const [storeList, setStoreList] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [mutating, setMutating] = useState(false);
  const [actionError, setActionError] = useState("");
  const [deleteModal, setDeleteModal] = useState(false);
  const [deletedStore, setDeletedStore] = useState({
    storeId: "",
    name: "",
  });
  const [addToast, setAddToast] = useState(false);
  const [storeDraft, setStoreDraft] = useState(emptyStoreCandidateDraft);
  const [details, setDetails] = useState({ phoneNumber: "", businessRegistrationNumber: "", hireDate: "" });
  const [registrationError, setRegistrationError] = useState("");
  const [reload, setReload] = useState(0);
  const [registered, setRegistered] = useState(() => location.state?.ownerRegistrationComplete === true
    ? registrationNotice(location.state.ownerRegistrationLocationConfigured === true) : "");
  const registration = useOwnerRegistration(result => {
    setAddToast(false); setStoreDraft(emptyStoreCandidateDraft());
    setDetails({ phoneNumber: "", businessRegistrationNumber: "", hireDate: "" });
    setRegistered(registrationNotice(result.locationConfigured === true));
    // Carry only non-personal flags through the active-store boundary's remount.
    navigate(location.pathname, { replace: true, state: { ownerRegistrationComplete: true,
      ownerRegistrationLocationConfigured: result.locationConfigured === true } });
    setReload(previous => previous + 1);
  });
  useEffect(() => {
    if (location.state?.ownerRegistrationComplete === true)
      navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [response, active] = await Promise.all([getOwnerStoreList(), getActiveStore()]);
        if (cancelled) return;

        const formattedList = response.map((store) => ({
          storeId: store.storeId,
          name: store.name,
          address: store.address || (store.storeId === active?.storeId ? active.address : ""),
        }));
        setActiveId(active?.storeId);
        setStoreList(formattedList);
        setLoadError('');
      } catch {
        if (cancelled) return;
        setStoreList([]);
        setLoadError('매장 목록을 불러오지 못했습니다. 권한과 연결 상태를 확인해주세요.');
      }
    })();
    return () => { cancelled = true; };
  }, [addToast, deleteModal, reload]);

  const handleDeleteStore = async () => {
    if (mutating) return;
    setMutating(true);
    setActionError("");
    try {
      await deleteOwnerStore(deletedStore.storeId);
      setDeleteModal(false);
      setDeletedStore("");
    } catch (error) {
      setActionError(error.response?.data?.message || "소속 해제 결과를 확인하지 못했어요. 매장 목록에서 다시 확인해주세요.");
    } finally {
      setMutating(false);
    }
  };

  //매장 추가
  const handleAddStore = async () => {
    if (registration.busy || !registration.ready) return;
    setRegistrationError("");
    try {
      await registration.submit(buildOwnerRegistration(storeDraft, details));
    } catch (error) {
      setRegistrationError(error.message || "입력한 매장 정보를 확인해 주세요.");
    }
  };

  return (
    <div className="w-full h-full flex flex-col overflow-y-auto">
      <TopBar title="내 매장 관리" />
      <div className="store-management">
        <h1>등록 매장</h1>
        {!loadError && (storeList == null ? <p role="status">매장 목록을 불러오고 있어요.</p> :
          <div className="work-summary"><span>등록 매장 {storeList.length}곳</span>
            <strong>{storeList.find(store => store.storeId === activeId)?.name || (storeList.length ? '등록된 매장' : '등록한 매장이 없어요.')}</strong>
          </div>)}
        {loadError && <p role="alert">{loadError}</p>}
        {registered && <p role="status">{registered}</p>}
        {registration.pending && !addToast && <button type="button" onClick={() => setAddToast(true)} className="rssol-registration-button">확인 중인 매장 등록 계속하기</button>}
        {storeList?.map(store => (
          <StoreItem
            key={store.storeId}
            current={store.storeId === activeId}
            store={store}
            onClick={() => {
              setActionError("");
              setDeleteModal(true);
              setDeletedStore(store);
            }}
          />
        ))}
        <button
          type="button" aria-label="매장 추가 등록"
          className="rssol-registration-button rssol-registration-button--add my-2"
          onClick={() => setAddToast(true)}
        >
          <AddIcon />
          <p className="text-[16px] font-[500]">매장 추가 등록</p>
        </button>
        {deleteModal && (
          <Modal
            xx={true}
            onClose={() => {
              setDeleteModal(false);
            }}
          >
            <div className="flex flex-col justify-center w-full py-3 px-1 gap-5">
              <div className="text-[14px] font-[500] text-center mt-2">
                <p>&apos;{deletedStore.name}&apos;을 내 매장에서</p>
                <p>삭제할까요?</p>
              </div>
              {actionError && <p role="alert">{actionError}</p>}
              <div className="flex flex-row w-full items-center gap-2">
                <Button
                  className="flex flex-1/2 w-[136px] h-[33px] bg-[#fdfffe] border-[1px] border-black"
                  onClick={() => {
                    setDeleteModal(false);
                    setDeletedStore("");
                  }}
                >
                  아니오
                </Button>
                <Button
                  className="flex flex-1/2 w-[136px] h-[33px]"
                  disabled={mutating} onClick={handleDeleteStore}
                >
                  예
                </Button>
              </div>
            </div>
          </Modal>
        )}
        {addToast && (
          <Toast isOpen={addToast} onClose={() => { if (!registration.busy) setAddToast(false); }}>
            <div className="w-full max-h-[80vh] overflow-y-auto pb-2">
            <p className="text-[16px] font-[600]">매장 추가 등록</p>
            {(registrationError || registration.message) && <p role="status" className="text-sm text-red-700 mt-3">{registrationError || registration.message}</p>}
            {!registration.ready && registration.message && <button type="button" onClick={registration.initialize} className="rssol-registration-button mt-2">등록 상태 다시 확인</button>}
            {registration.pending && <div className="border rounded-lg p-3 mt-3 text-sm">
              <p>확인 중인 등록이 있습니다. 입력 내용은 기기에 저장하지 않아 새로고침 후에는 이전과 동일하게 다시 입력해야 합니다.</p>
              <button type="button" onClick={registration.check} disabled={registration.busy} className="rssol-registration-button mt-2">매장 등록 처리 결과 다시 확인</button>
            </div>}
            <div className="flex flex-col w-full gap-3 my-5">
              <StoreCandidateEditor value={storeDraft} onChange={setStoreDraft} disabled={registration.busy} />
              {[["phoneNumber", "매장 전화번호", "text"], ["businessRegistrationNumber", "사업자 등록 번호", "text"], ["hireDate", "입사 날짜", "date"]].map(([field, label, type]) =>
                <label key={field} className="text-sm">{label}<input aria-label={label} type={type} value={details[field]} disabled={registration.busy}
                  onChange={event => { setRegistrationError(""); setDetails(previous => ({ ...previous, [field]: event.target.value })); }} className="border rounded-lg p-3 w-full mt-1" /></label>)}
            </div>
            <button
              type="button" disabled={registration.busy || !registration.ready}
              className="rssol-registration-button rssol-registration-button--primary"
              onClick={handleAddStore}
            >
              {registration.busy ? "등록 확인 중..." : "추가하기"}
            </button>
            </div>
          </Toast>
        )}
      </div>
    </div>
  );
}

export default ManageStore;
