import { useMemo } from "react";
import { Auth0Provider, useAuth0 } from "@auth0/auth0-react";
import React from "react";
import ReactDOM from "react-dom/client";
import App, { type AuthState } from "./App";
import "./index.css";

const configuredAuth0Domain = import.meta.env.VITE_AUTH0_DOMAIN?.trim();
const configuredAuth0ClientId = import.meta.env.VITE_AUTH0_CLIENT_ID?.trim();
const auth0Domain = configuredAuth0Domain && !configuredAuth0Domain.includes("<")
  ? configuredAuth0Domain.replace(/^https?:\/\//, "").replace(/\/$/, "")
  : "";
const auth0ClientId = configuredAuth0ClientId && !configuredAuth0ClientId.includes("<")
  ? configuredAuth0ClientId
  : "";
const apiAudience = "https://api.careerpath.local";
const authScopes = "openid profile email";

function AuthenticatedApp() {
  const { isLoading, isAuthenticated, getAccessTokenSilently, loginWithRedirect, logout } = useAuth0();
  const auth = useMemo<AuthState>(() => ({
    isLoading,
    isAuthenticated,
    getAccessToken: async () => {
      const accessToken = await getAccessTokenSilently({
        authorizationParams: { audience: apiAudience, scope: authScopes },
      });
      if (!accessToken) throw new Error("Auth0 did not return an access token.");
      return accessToken;
    },
    login: () => loginWithRedirect({
      appState: {
        returnTo: `${window.location.pathname}${window.location.search}${window.location.hash}`,
      },
      authorizationParams: { audience: apiAudience, scope: authScopes },
    }),
    logout: () => logout({ logoutParams: { returnTo: window.location.origin } }),
  }), [getAccessTokenSilently, isAuthenticated, isLoading, loginWithRedirect, logout]);

  return <App auth={auth} />;
}

function Root() {
  if (!auth0Domain || !auth0ClientId) return <App />;
  return (
    <Auth0Provider
      domain={auth0Domain}
      clientId={auth0ClientId}
      authorizationParams={{
        redirect_uri: window.location.origin,
        audience: apiAudience,
        scope: authScopes,
      }}
    >
      <AuthenticatedApp />
    </Auth0Provider>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
