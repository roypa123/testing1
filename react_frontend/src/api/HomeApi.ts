import api from "./axios";
import type { Todo, CreateTodoDto } from "../types/Home.types";

export const todoApi = {
  getTodos: async (): Promise<Todo[]> => {
    const { data } = await api.get<{data: Todo[]}>("/todos");
    
    return data.data;
  },

  getTodo: async(id: number): Promise<Todo[]> =>{
    const { data } = await api.get<Todo[]>(`/todos/${id}`)
    return data;
  },

  createTodo: async (payload: CreateTodoDto): Promise<Todo> => {
    const { data } = await api.post<Todo>("todos", payload);
    return data;
  },

  updateTodo: async(
    id: number,
    payload: Partial<Todo>
  ): Promise<Todo> => {
     const { data } = await api.patch<Todo>(`/todos/${id}`, payload);
     return data;
  },



  deleteTodo: async (id: number):Promise<void> => {
    await api.delete(`/todos/${id}`)
  }
};
