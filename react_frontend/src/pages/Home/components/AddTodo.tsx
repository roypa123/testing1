import { useState } from "react";

import { useCreateTodo } from "../../../hooks/useTodos";

function AddTodo() {
  const [title, setTitle] = useState("");

  const createMutation = useCreateTodo();

  const handleAdd = () => {
    if (!title.trim()) return;

    createMutation.mutate(
      { title: title.trim(), description: "", completed: true },
      {
        onSuccess: () => setTitle(""),
      },
    );
  };

  return (
    <div>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Enter task..."
        onKeyDown={(e) => e.key === "Enter" && handleAdd()}
      />

      <button onClick={handleAdd} disabled={createMutation.isPending}>
        {createMutation.isPending ? "Adding..." : "Add"}
      </button>
    </div>
  );
}

export default AddTodo;
