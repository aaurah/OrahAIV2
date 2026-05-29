import { useState } from "react";
import { Link } from "wouter";
import { TerminalSquare, Plus, Activity, Cpu, Server, Database } from "lucide-react";
import { useListProjects, useCreateProject, getListProjectsQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQueryClient } from "@tanstack/react-query";

export function Home() {
  const { data: projects, isLoading } = useListProjects();
  const createProject = useCreateProject();
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    language: "typescript",
    isPublic: false
  });

  const handleCreate = () => {
    if (!formData.name) return;
    
    createProject.mutate({
      data: formData
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
        setIsDialogOpen(false);
        setFormData({ name: "", description: "", language: "typescript", isPublic: false });
      }
    });
  };

  const getLanguageColor = (lang: string) => {
    switch(lang.toLowerCase()) {
      case 'typescript': return 'text-blue-400 bg-blue-400/10 border-blue-400/20';
      case 'javascript': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20';
      case 'python': return 'text-green-400 bg-green-400/10 border-green-400/20';
      case 'rust': return 'text-orange-400 bg-orange-400/10 border-orange-400/20';
      case 'go': return 'text-cyan-400 bg-cyan-400/10 border-cyan-400/20';
      default: return 'text-primary bg-primary/10 border-primary/20';
    }
  };

  const getLanguageIcon = (lang: string) => {
    switch(lang.toLowerCase()) {
      case 'typescript': 
      case 'javascript': return <Cpu className="w-3 h-3" />;
      case 'python': return <Database className="w-3 h-3" />;
      default: return <Server className="w-3 h-3" />;
    }
  };

  return (
    <div className="flex-1 overflow-auto bg-background p-6 md:p-10">
      <div className="max-w-7xl mx-auto space-y-8">
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-3">
              <TerminalSquare className="w-8 h-8 text-primary" />
              WORKSPACE
            </h1>
            <p className="text-muted-foreground mt-2 font-mono text-sm">System ready. Select a project to initialize.</p>
          </div>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono font-bold tracking-wider rounded-sm shadow-[0_0_15px_rgba(var(--primary),0.3)] hover:shadow-[0_0_25px_rgba(var(--primary),0.5)] transition-all">
                <Plus className="w-4 h-4 mr-2" />
                NEW_PROJECT
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px] bg-card border-border shadow-2xl">
              <DialogHeader>
                <DialogTitle className="font-mono text-primary">INITIALIZE_PROJECT</DialogTitle>
                <DialogDescription className="text-muted-foreground">
                  Create a new coding environment.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="name" className="font-mono text-xs">PROJECT_NAME</Label>
                  <Input 
                    id="name" 
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    className="bg-secondary/50 border-border font-mono text-sm focus-visible:ring-primary" 
                    placeholder="e.g. quantum-engine" 
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="language" className="font-mono text-xs">RUNTIME_ENV</Label>
                  <Select 
                    value={formData.language} 
                    onValueChange={(val) => setFormData({...formData, language: val})}
                  >
                    <SelectTrigger className="bg-secondary/50 border-border font-mono text-sm focus:ring-primary">
                      <SelectValue placeholder="Select runtime" />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border">
                      <SelectItem value="typescript">TypeScript</SelectItem>
                      <SelectItem value="python">Python</SelectItem>
                      <SelectItem value="rust">Rust</SelectItem>
                      <SelectItem value="go">Go</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description" className="font-mono text-xs">DESCRIPTION</Label>
                  <Textarea 
                    id="description" 
                    value={formData.description}
                    onChange={(e) => setFormData({...formData, description: e.target.value})}
                    className="bg-secondary/50 border-border font-sans resize-none h-20 focus-visible:ring-primary" 
                  />
                </div>
              </div>
              <DialogFooter>
                <Button 
                  onClick={handleCreate} 
                  disabled={!formData.name || createProject.isPending}
                  className="bg-primary text-primary-foreground font-mono"
                >
                  {createProject.isPending ? "INITIALIZING..." : "CREATE"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {isLoading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="bg-card border-border">
                <CardHeader className="space-y-2">
                  <Skeleton className="h-5 w-1/2 bg-secondary" />
                  <Skeleton className="h-4 w-3/4 bg-secondary" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-20 w-full bg-secondary" />
                </CardContent>
              </Card>
            ))
          ) : projects?.length === 0 ? (
            <div className="col-span-full py-20 text-center border border-dashed border-border rounded-lg bg-card/30">
              <Activity className="w-12 h-12 text-muted-foreground/50 mx-auto mb-4" />
              <h3 className="font-mono text-lg font-medium text-foreground mb-1">NO_PROJECTS_FOUND</h3>
              <p className="text-muted-foreground text-sm max-w-sm mx-auto">
                Your workspace is empty. Initialize a new project to begin.
              </p>
            </div>
          ) : (
            projects?.map((project) => (
              <Link key={project.id} href={`/projects/${project.id}`} data-testid={`project-card-${project.id}`}>
                <Card className="bg-card border-border hover:border-primary/50 transition-colors cursor-pointer group h-full flex flex-col hover:shadow-[0_0_30px_rgba(var(--primary),0.1)]">
                  <CardHeader className="pb-4">
                    <div className="flex justify-between items-start mb-2">
                      <Badge variant="outline" className={`font-mono text-[10px] rounded-sm px-2 py-0 border flex items-center gap-1 ${getLanguageColor(project.language)}`}>
                        {getLanguageIcon(project.language)}
                        {project.language.toUpperCase()}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground font-mono uppercase">
                        {new Date(project.updatedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <CardTitle className="font-mono text-lg tracking-tight group-hover:text-primary transition-colors truncate">
                      {project.name}
                    </CardTitle>
                    <CardDescription className="text-muted-foreground line-clamp-2 mt-2 font-sans min-h-[40px]">
                      {project.description || "No description provided."}
                    </CardDescription>
                  </CardHeader>
                  <div className="flex-1" />
                  <CardFooter className="pt-4 border-t border-border/50 bg-secondary/20">
                    <div className="flex items-center text-xs text-muted-foreground font-mono w-full justify-between">
                      <span className="flex items-center gap-1">
                        <TerminalSquare className="w-3 h-3" />
                        ID_{project.id.toString().padStart(4, '0')}
                      </span>
                      <span className="text-primary/70 group-hover:text-primary transition-colors flex items-center gap-1">
                        ENTER <span className="opacity-0 group-hover:opacity-100 transition-opacity translate-x-[-5px] group-hover:translate-x-0">&rarr;</span>
                      </span>
                    </div>
                  </CardFooter>
                </Card>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}