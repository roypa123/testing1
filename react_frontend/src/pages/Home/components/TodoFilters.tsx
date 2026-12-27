import { useTodoStore } from "../../../store/HomeStore";

function TodoFilters() {
  const setFilter = useTodoStore((state) => state.setFilter);

  return (
    <div style={{ margin: "20px 0" }}>
      {(["all", "completed"] as const).map((item) => (
        <button
          key={item}
          onClick={() => setFilter(item)}
          style={{ marginRight: 10 }}
        >
          {item.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export default TodoFilters;
