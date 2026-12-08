import React, { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { FileText, ImagePlus, Trash2, Download, Images } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
// Uploaded files are served from the server root (/uploads/...), not /api.
const FILE_BASE_URL = API_BASE_URL.replace(/\/api\/?$/, '');

interface FacultyDocument {
  id: number;
  title: string | null;
  file_name: string;
  file_path: string;
  file_size: number;
  file_type: string;
  uploaded_at: string;
}

const fileUrl = (p: string) => (/^https?:\/\//i.test(p) ? p : `${FILE_BASE_URL}/${p.replace(/^\//, '')}`);
const isImage = (d: FacultyDocument) => /^image\//.test(d.file_type) && !/heic|heif/.test(d.file_type);
const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem('levify_token')}` });

export default function FacultyDocumentsPage() {
  const [docs, setDocs] = useState<FacultyDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<FacultyDocument | null>(null);
  const [toDelete, setToDelete] = useState<FacultyDocument | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/faculty-documents/mine`, { headers: authHeader() });
      const data = await res.json();
      if (data.success) {
        setDocs(data.documents);
        setError(null);
      } else {
        setError(data.message);
      }
    } catch {
      setError('Could not load your files. Check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    const tooBig = picked.filter((f) => f.size > 10 * 1024 * 1024);
    if (tooBig.length) toast.error(`${tooBig.length} file(s) are over 10MB and were skipped`);
    setFiles(picked.filter((f) => f.size <= 10 * 1024 * 1024).slice(0, 10));
    e.target.value = '';
  };

  const upload = async () => {
    if (!files.length) return void toast.error('Choose at least one file');
    const fd = new FormData();
    fd.append('title', title);
    files.forEach((f) => fd.append('files', f));
    setUploading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/faculty-documents`, { method: 'POST', headers: authHeader(), body: fd });
      const data = await res.json();
      if (!data.success) return void toast.error('Upload failed', { description: data.message });
      toast.success(data.message);
      setFiles([]);
      setTitle('');
      load();
    } catch {
      toast.error('Upload failed', { description: 'Check your connection and try again.' });
    } finally {
      setUploading(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    const res = await fetch(`${API_BASE_URL}/faculty-documents/${toDelete.id}`, { method: 'DELETE', headers: authHeader() });
    const data = await res.json();
    if (data.success) {
      toast.success('File deleted');
      setDocs((d) => d.filter((x) => x.id !== toDelete.id));
      if (preview?.id === toDelete.id) setPreview(null);
    } else {
      toast.error('Could not delete file', { description: data.message });
    }
    setToDelete(null);
  };

  return (
    <DashboardLayout>
      <PageHeader
        title="My S.O. Gallery"
        description="Keep copies of your Special Orders safe. Only you can see these files."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2"><ImagePlus className="h-5 w-5" />Upload Special Orders</CardTitle>
          <CardDescription>Photos or PDF scans, up to 10 files at a time (max 10MB each)</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="so-title">Label (optional)</Label>
              <Input id="so-title" placeholder="e.g. S.O. No. 123, s. 2026 — Designation as Program Chair" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <Input id="so-files" type="file" accept="image/*,.pdf" multiple className="hidden" onChange={onPick} />
              <Button variant="outline" asChild><label htmlFor="so-files" className="cursor-pointer">Choose files</label></Button>
              <Button onClick={upload} disabled={uploading || !files.length}>{uploading ? 'Uploading...' : `Upload${files.length ? ` ${files.length}` : ''}`}</Button>
            </div>
          </div>
          {files.length > 0 && (
            <p className="text-sm text-muted-foreground">{files.map((f) => f.name).join(', ')}</p>
          )}
        </CardContent>
      </Card>

      <div className="mt-6">
        {isLoading ? (
          <p className="text-center text-muted-foreground py-12">Loading...</p>
        ) : error ? (
          <p className="text-center text-destructive py-12">{error}</p>
        ) : docs.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              <Images className="mx-auto h-10 w-10 mb-3 opacity-60" />
              <p>No Special Orders yet. Upload your first S.O. above.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {docs.map((d) => (
              <div key={d.id} className="group rounded-lg border bg-card overflow-hidden">
                <button type="button" className="block w-full aspect-[3/4] bg-muted" onClick={() => setPreview(d)} aria-label={`Open ${d.title || d.file_name}`}>
                  {isImage(d) ? (
                    <img src={fileUrl(d.file_path)} alt={d.title || d.file_name} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <span className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
                      <FileText className="h-10 w-10" />
                      <span className="text-xs uppercase">{d.file_name.split('.').pop()}</span>
                    </span>
                  )}
                </button>
                <div className="p-3 space-y-1">
                  <p className="text-sm font-medium truncate" title={d.title || d.file_name}>{d.title || d.file_name}</p>
                  <p className="text-xs text-muted-foreground">{new Date(d.uploaded_at).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' })}</p>
                  <div className="flex gap-1 pt-1">
                    <Button variant="ghost" size="sm" asChild>
                      <a href={fileUrl(d.file_path)} target="_blank" rel="noreferrer" aria-label="Download"><Download className="h-4 w-4" /></a>
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setToDelete(d)} aria-label="Delete"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{preview?.title || preview?.file_name}</DialogTitle>
            <DialogDescription>{preview?.file_name}</DialogDescription>
          </DialogHeader>
          {preview && (isImage(preview) ? (
            <img src={fileUrl(preview.file_path)} alt={preview.title || preview.file_name} className="max-h-[70vh] w-full object-contain rounded" />
          ) : (
            <a href={fileUrl(preview.file_path)} target="_blank" rel="noreferrer" className="underline text-sm">Open the file in a new tab</a>
          ))}
        </DialogContent>
      </Dialog>

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Delete this file?</DialogTitle>
            <DialogDescription>{toDelete?.title || toDelete?.file_name} will be removed from your gallery.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>Cancel</Button>
            <Button variant="destructive" onClick={remove}>Delete file</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}