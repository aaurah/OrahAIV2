import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { AppLayout } from "@/components/layout/app-layout";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { Home } from "@/pages/home";
import { CreatePage } from "@/pages/create";
import { ProjectWorkspace } from "@/pages/project";
import { ChatScreen } from "@/pages/chat";
import { AdminPanel } from "@/pages/admin";
import { AccountPage } from "@/pages/account";
import { BinPage } from "@/pages/bin";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Switch>
      <Route path="/">
        <AppLayout>
          <Home />
        </AppLayout>
      </Route>
      <Route path="/create">
        <AppLayout>
          <CreatePage />
        </AppLayout>
      </Route>
      <Route path="/projects/:id">
        <ProjectWorkspace />
      </Route>
      <Route path="/projects/:id/chat">
        <ChatScreen />
      </Route>
      <Route path="/admin">
        <AppLayout>
          <AdminPanel />
        </AppLayout>
      </Route>
      <Route path="/account">
        <AppLayout>
          <AccountPage />
        </AppLayout>
      </Route>
      <Route path="/bin">
        <BinPage />
      </Route>
      <Route>
        <AppLayout>
          <NotFound />
        </AppLayout>
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
