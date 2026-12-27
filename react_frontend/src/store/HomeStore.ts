import { create } from "zustand";
import type { TodoFilter } from "../types/Home.types";


interface TodoStore{
    search: string;
    filter: TodoFilter;
    selectedTodoId: number | null;
    isCreateModalOpen: boolean;

    setSearch: (search: string) => void;
    setFilter: (filter: TodoFilter) => void;
    setSelectedTodoId: (id: number | null) => void;
    setCreateModalOpen: (open: boolean) => void;

}

export const useTodoStore = create<TodoStore>((set)=>({
    search: "",
    filter: "all",
    selectedTodoId: null,
    isCreateModalOpen: false,

    setSearch: (search) => set({ search }),
    setFilter: (filter) => set({ filter }),
    setSelectedTodoId: (id) => set({ selectedTodoId: id}),
    setCreateModalOpen: (open) => set({ isCreateModalOpen: open}),


}))