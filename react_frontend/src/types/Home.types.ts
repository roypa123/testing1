export interface Todo {
    id: number;
    title: string;
    description: string;
    completed: boolean;
}

export interface CreateTodoDto{
    title: string
    description: string;
    completed: boolean;
}


export type TodoFilter = "all" | "active" | "completed"