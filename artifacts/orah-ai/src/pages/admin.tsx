import { useGetStats, useListUsers, getGetStatsQueryKey, getListUsersQueryKey } from "@workspace/api-client-react";
import { Activity, Users, Database, FileCode2, MessageSquare } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export function AdminPanel() {
  const { data: stats, isLoading: statsLoading } = useGetStats({
    query: { queryKey: getGetStatsQueryKey() }
  });
  
  const { data: users, isLoading: usersLoading } = useListUsers({
    query: { queryKey: getListUsersQueryKey() }
  });

  return (
    <div className="flex-1 overflow-auto bg-background p-6 md:p-10">
      <div className="max-w-7xl mx-auto space-y-10">
        
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-3 font-mono">
            <Activity className="w-8 h-8 text-primary" />
            SYSTEM_TELEMETRY
          </h1>
          <p className="text-muted-foreground mt-2 font-mono text-sm border-l-2 border-primary pl-3 ml-1">
            Global platform metrics and active personnel.
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard 
            title="TOTAL_PROJECTS" 
            value={stats?.totalProjects} 
            icon={Database} 
            loading={statsLoading} 
            color="text-blue-400"
          />
          <StatCard 
            title="TOTAL_FILES" 
            value={stats?.totalFiles} 
            icon={FileCode2} 
            loading={statsLoading}
            color="text-emerald-400" 
          />
          <StatCard 
            title="TOTAL_MESSAGES" 
            value={stats?.totalMessages} 
            icon={MessageSquare} 
            loading={statsLoading} 
            color="text-orange-400"
          />
          <StatCard 
            title="ACTIVE_USERS" 
            value={stats?.totalUsers} 
            icon={Users} 
            loading={statsLoading} 
            color="text-primary"
          />
        </div>

        {/* Users Table */}
        <div className="mt-12 space-y-4">
          <h2 className="text-xl font-bold tracking-tight font-mono text-foreground">PERSONNEL_DIRECTORY</h2>
          
          <div className="border border-border rounded-lg overflow-hidden bg-card/50 backdrop-blur">
            <Table>
              <TableHeader className="bg-secondary/80">
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="font-mono text-xs text-muted-foreground w-[100px]">ID</TableHead>
                  <TableHead className="font-mono text-xs text-muted-foreground">USERNAME</TableHead>
                  <TableHead className="font-mono text-xs text-muted-foreground">EMAIL</TableHead>
                  <TableHead className="font-mono text-xs text-muted-foreground">STATUS</TableHead>
                  <TableHead className="font-mono text-xs text-muted-foreground text-right">JOINED</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usersLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i} className="border-border">
                      <TableCell><Skeleton className="h-4 w-8 bg-secondary" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-24 bg-secondary" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-40 bg-secondary" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-16 bg-secondary" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-24 bg-secondary ml-auto" /></TableCell>
                    </TableRow>
                  ))
                ) : users?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-10 text-muted-foreground font-mono">
                      No personnel records found.
                    </TableCell>
                  </TableRow>
                ) : (
                  users?.map((user) => (
                    <TableRow key={user.id} className="border-border hover:bg-secondary/30 transition-colors">
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {user.id.toString().padStart(4, '0')}
                      </TableCell>
                      <TableCell className="font-mono font-medium text-foreground">
                        {user.username}
                      </TableCell>
                      <TableCell className="font-sans text-sm text-muted-foreground">
                        {user.email}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] font-mono border-primary/30 text-primary bg-primary/5">
                          ACTIVE
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground">
                        {new Date(user.createdAt).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>

      </div>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, loading, color }: { title: string, value?: number, icon: any, loading: boolean, color: string }) {
  return (
    <Card className="bg-card/50 border-border backdrop-blur">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-mono font-semibold tracking-wider text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className={`w-4 h-4 ${color}`} />
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-16 bg-secondary mt-1" />
        ) : (
          <div className="text-3xl font-bold font-mono tracking-tighter text-foreground">
            {value?.toLocaleString() || "0"}
          </div>
        )}
      </CardContent>
    </Card>
  );
}