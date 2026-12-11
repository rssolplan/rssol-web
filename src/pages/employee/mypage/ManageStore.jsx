import { useState, useEffect } from "react";
import TopBar from "../../../components/layout/header/TopBar.jsx";
import MessageModal from "../../../components/common/MessageModal.jsx";
import StoreItem from "../../../components/mypage/StoreItem.jsx";
import AddIcon from "../../../assets/icons/AddIcon.jsx";
import Modal from "../../../components/common/Modal.jsx";
import Button from "../../../components/common/Button.jsx";
import Toast from "../../../components/common/Toast.jsx";
import SaveIcon from "../../../assets/icons/SaveIcon.jsx";
import CalendarIcon from "../../../assets/icons/CalendarIcon.jsx";
import AddItem from "../../../components/mypage/AddItem.jsx";
import Footer from "../../../components/layout/footer/Footer.jsx";
import {
  getStaffStoreList,
  getActiveStore,
  deleteStaffStore,
  addStaffStore,
} from "../../../services/MypageService.js";

function ManageStore() {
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
  const [successModal, setSuccessModal] = useState(false);
  const [newStore, setNewStore] = useState([
    {
      icon: <SaveIcon />,
      title: "매장 등록 코드",
      content: "",
    },
    {
      icon: <CalendarIcon />,
      title: "입사 날짜",
      content: "",
      type: "date",
    },
  ]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [response, active] = await Promise.all([getStaffStoreList(), getActiveStore()]);

        if (cancelled) return;
        const formattedList = response.map((store) => ({
          storeId: store.storeId,
          name: store.name,
          address: store.address || (store.storeId === active?.storeId ? active.address : ""),
        }));
        setActiveId(active?.storeId);
        setStoreList(formattedList);
        setLoadError('');
      } catch (error) {
        if (cancelled) return;
        console.error("요청 실패", error?.response?.status ?? "unknown");
        setStoreList([]);
        setLoadError('매장 목록을 불러오지 못했습니다. 권한과 연결 상태를 확인해주세요.');
      }
    })();
    return () => { cancelled = true; };
  }, [addToast, deleteModal]);

  //매장 삭제
  const handleDeleteStore = async () => {
    if (mutating) return;
    setMutating(true);
    setActionError("");
    try {
      await deleteStaffStore(deletedStore.storeId);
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
    if (mutating) return;
    setMutating(true);
    setActionError("");
    try {
      // 필수 필드 검증
      if (!newStore[0].content || !newStore[1].content) {
        alert("매장 등록 코드와 입사날짜를 모두 입력해주세요.");
        return;
      }
      await addStaffStore(newStore[0].content.trim(), newStore[1].content);
      setAddToast(false);
      setSuccessModal(true);

      setNewStore([
        {
          icon: <SaveIcon />,
          title: "매장 등록 코드",
          content: "",
        },
        {
          icon: <CalendarIcon />,
          title: "입사 날짜",
          content: "",
          type: "date",
        },
      ]);
    } catch (error) {
      console.error("요청 실패", error?.response?.status ?? "unknown");
      setActionError(error.response?.data?.message || "등록 결과를 확인하지 못했어요. 매장 목록을 다시 확인해주세요.");
    } finally {
      setMutating(false);
    }
  };

  return (
    <div className="flex flex-col w-full h-full">
      <TopBar title="등록 매장 관리" />
      <main className="flex-1 overflow-y-auto">
      <div className="store-management">
        <h1>등록 매장</h1>
        {!loadError && (storeList == null ? <p role="status">매장 목록을 불러오고 있어요.</p> :
          <div className="work-summary"><span>등록 매장 {storeList.length}곳</span>
            <strong>{storeList.find(store => store.storeId === activeId)?.name || (storeList.length ? '등록된 매장' : '등록한 매장이 없어요.')}</strong>
          </div>)}
        {loadError && <p role="alert">{loadError}</p>}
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
        <div
          className="flex flex-row items-center justify-center my-2 gap-3 cursor-pointer"
          onClick={() => { setActionError(""); setAddToast(true); }}
        >
          <AddIcon />
          <p className="text-[16px] font-[500]">매장 추가 등록</p>
        </div>
        {deleteModal && (
          <Modal
            xx={true}
            onClose={() => {
              setDeleteModal(false);
            }}
          >
            <div className="flex flex-col justify-center w-full py-3 px-1 gap-5">
              <div className="text-[14px] font-[500] text-center">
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
                  className="flex flex-1/2 w-[136px] h-[33px] !bg-[#3370FF] text-white"
                  disabled={mutating} onClick={handleDeleteStore}
                >
                  예
                </Button>
              </div>
            </div>
          </Modal>
        )}
        {addToast && (
          <Toast isOpen={addToast} onClose={() => setAddToast(false)}>
            <p className="text-[16px] font-[600]">매장 추가 등록</p>
            <div className="flex flex-col w-full gap-3 my-5">
              {newStore.map((store, index) => (
                <AddItem
                  key={index}
                  data={store}
                  index={index}
                  onChange={(index, value) => {
                    const updatedStore = [...newStore];
                    updatedStore[index] = {
                      ...updatedStore[index],
                      content: value,
                    };
                    setNewStore(updatedStore);
                  }}
                />
              ))}
            </div>
            {actionError && <p role="alert">{actionError}</p>}
            <Button
              className="w-full max-w-[361px] h-[48px] text-[16px] font-[600]"
              disabled={mutating} onClick={handleAddStore}
            >
              추가하기
            </Button>
          </Toast>
        )}
        <MessageModal
          isOpen={successModal}
          onClose={() => setSuccessModal(false)}
        >
          추가 완료되었어요!
        </MessageModal>
      </div>
      </main>
      <Footer />
    </div>
  );
}

export default ManageStore;
