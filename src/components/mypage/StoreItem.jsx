import DeleteIcon from "../../assets/icons/DeleteIcon.jsx";

export default function StoreItem({ store, onClick, current }) {
  return (
    <div className="store-row">
      <div>
        <strong>{store.name}</strong>
        {current && <small>현재 매장</small>}
        {store.address && <p>{store.address}</p>}
      </div>
      <button type="button" className="circle-action" aria-label={store.name + " 목록에서 삭제"} onClick={onClick}>
        <DeleteIcon />
      </button>
    </div>
  );
}
