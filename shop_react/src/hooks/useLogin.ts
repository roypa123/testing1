import { useMutation } from "@tanstack/react-query";

import { AuthApi } from "../api/auth_api";
import { useAuthStore } from "../store/authStore";

export const useLogin = () => {
   const login = useAuthStore((state)=>state.login);

   return useMutation({
    mutationFn: AuthApi.postLogin,
    
    onSuccess:(response) => {
        login(response.user, response.accessToken, response.refreshToken);
    }
   });
  

};