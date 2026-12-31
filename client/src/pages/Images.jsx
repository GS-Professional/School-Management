import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Pencil, Trash2 } from 'lucide-react';
import { Button, Drawer, Empty, Field, Input, Load, PageTitle, Select } from '../components/ui.jsx';
import { backend } from '../lib/api.js';
import { useToast } from '../lib/session.jsx';

export default function Images() {
  const query = useQuery({ queryKey: ['images'], queryFn: () => backend.get('/api/images') });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  return (
    <>
      <PageTitle title="Site images" sub="The pictures visitors see on the VidyaSetu sign-in page.">
        <Button kind="ink" onClick={() => { setEditing(null); setOpen(true); }}><ImagePlus className="size-[18px]" />Add image</Button>
      </PageTitle>
      <Load query={query}>
        {(data) => (data.images?.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
            {data.images.map((img, i) => (
              <article key={img.id} className="rise group overflow-hidden rounded-[28px] bg-sheet shadow-sheet transition duration-300 hover:-translate-y-1" style={{ '--i': i }}>
                <img src={img.url} alt={img.title} className="h-40 w-full bg-raised object-cover" />
                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display text-lg leading-tight font-semibold">{img.title}</h2>
                    <span className="rounded-full bg-ink/6 px-2.5 py-1 text-[13px] font-medium capitalize">{img.category}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-mute">{img.description || 'No description.'}</p>
                  <div className="mt-4 flex gap-2">
                    <Button onClick={() => { setEditing(img); setOpen(true); }}><Pencil className="size-4" />Edit</Button>
                    <RemoveButton image={img} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : <Empty title="No images yet">Add a hero image to customise the main site.</Empty>)}
      </Load>
      {open && <ImageForm image={editing} onClose={() => setOpen(false)} />}
    </>
  );
}

function RemoveButton({ image }) {
  const client = useQueryClient();
  const toast = useToast();
  const remove = useMutation({
    mutationFn: () => backend.delete(`/api/images/${image.id}`),
    onSuccess: async () => { toast('Image removed'); await client.invalidateQueries({ queryKey: ['images'] }); },
    onError: (e) => toast(e.message, true),
  });
  return (
    <Button kind="danger" disabled={remove.isPending} onClick={() => window.confirm(`Remove "${image.title}"?`) && remove.mutate()}>
      <Trash2 className="size-4" />Remove
    </Button>
  );
}

function ImageForm({ image, onClose }) {
  const client = useQueryClient();
  const toast = useToast();
  const [file, setFile] = useState(null);
  const save = useMutation({
    mutationFn: async (form) => {
      const f = Object.fromEntries(new FormData(form));
      if (image) return backend.put(`/api/images/${image.id}`, { title: f.title, url: f.url, category: f.category, description: f.description });
      if (file) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('title', f.title); fd.append('category', f.category); fd.append('description', f.description);
        const res = await fetch('/api/images', { method: 'POST', credentials: 'include', body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw Object.assign(new Error(data.error || 'Upload failed'), { status: res.status });
        return data;
      }
      return backend.post('/api/images', { title: f.title, url: f.url, category: f.category, description: f.description });
    },
    onSuccess: async () => { toast(image ? 'Image updated' : 'Image added'); await client.invalidateQueries({ queryKey: ['images'] }); onClose(); },
    onError: (e) => toast(e.message, true),
  });
  return (
    <Drawer title={image ? 'Edit image' : 'Add a site image'} onClose={onClose}>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); save.mutate(e.currentTarget); }}>
        <Field label="Title"><Input name="title" required defaultValue={image?.title} /></Field>
        <Field label="Category"><Select name="category" defaultValue={image?.category || 'gallery'}><option value="hero">Hero (sign-in)</option><option value="banner">Banner</option><option value="gallery">Gallery</option></Select></Field>
        {!image && <Field label="Or upload a file (max 2 MB)"><Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field>}
        <Field label="Image URL"><Input name="url" defaultValue={image?.url?.startsWith('data:') ? '' : image?.url} placeholder="https://…" /></Field>
        <Field label="Description"><Input name="description" defaultValue={image?.description} /></Field>
        <Button type="submit" kind="ink" className="h-11" disabled={save.isPending}>{image ? 'Save changes' : 'Add image'}</Button>
      </form>
    </Drawer>
  );
}
