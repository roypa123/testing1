import api from "./axios";
import type {LoginRequest, RegisterRequest,RefreshRequest,LogoutRequest } from "../types/auth.types";


export const AuthApi = {


    postLogin: async(payload: LoginRequest):Promise<> => {
        const { data } = await api.post<>("fdfd", payload);
        return data;
    }

    postRegister: async(payload: RegisterRequest):Promise<> => {
        const { data } = await api.post<>("fdfd", payload);
        return data;
    }

    postRefresh: async(payload: RefreshRequest):Promise<> => {
        const { data } = await api.post<>("fdfd", payload);
        return data;
    }

     postRefresh: async(payload: RefreshRequest):Promise<> => {
        const { data } = await api.post<>("fdfd", payload);
        return data;
    }





}