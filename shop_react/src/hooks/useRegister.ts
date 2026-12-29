import {useMutation} from "@tanstack/react-query";


import { AuthApi } from "../api/auth_api";
import { useAuthStore } from "../store/authStore";


export const useRegister = () => {
    const login = useAuthStore((state)=> state.register)

    return useMutation({
        mutationFn: AuthApi.postRegister,

        onSuccess: (response) => {
            login(response.user, response.accessToken, response.refreshToken);
        }
    })
}
