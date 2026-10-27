import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

export type UploadedImage = {
  storage_path: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
  previewUrl: string;
};

const ACCEPTED = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"];
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_FILES = 6;

type Props = {
  userId: string;
  value: UploadedImage[];
  onChange: (next: UploadedImage[]) => void;
};

/** Uploads product images straight into the user's private storage folder. */
export function ImageUploader({ userId, value, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length || busy) return;
    const selected = Array.from(files).slice(0, MAX_FILES - value.length);
    if (!selected.length) {
      toast.error(`You can attach up to ${MAX_FILES} images.`);
      return;
    }

    setBusy(true);
    const uploaded: UploadedImage[] = [];
    for (const file of selected) {
      if (!ACCEPTED.includes(file.type)) {
        toast.error(`${file.name} is not a supported image format.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        toast.error(`${file.name} is larger than 8 MB.`);
        continue;
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${userId}/uploads/${crypto.randomUUID()}-${safeName}`;
      const { error } = await supabase.storage.from("product-images").upload(path, file, {
        contentType: file.type,
        upsert: false,
      });
      if (error) {
        toast.error(`Could not upload ${file.name}`, { description: error.message });
        continue;
      }
      uploaded.push({
        storage_path: path,
        file_name: file.name,
        content_type: file.type,
        size_bytes: file.size,
        previewUrl: URL.createObjectURL(file),
      });
    }
    setBusy(false);
    if (uploaded.length) {
      onChange([...value, ...uploaded]);
      toast.success(`${uploaded.length} image${uploaded.length > 1 ? "s" : ""} uploaded`);
    }
    if (inputRef.current) inputRef.current.value = "";
  };

  const remove = async (image: UploadedImage) => {
    if (busy) return;
    const { error } = await supabase.storage.from("product-images").remove([image.storage_path]);
    if (error) {
      toast.error("Could not remove image", { description: error.message });
      return;
    }
    URL.revokeObjectURL(image.previewUrl);
    onChange(value.filter((i) => i.storage_path !== image.storage_path));
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(",")}
        multiple
        className="sr-only"
        onChange={(event) => void handleFiles(event.target.files)}
      />

      <div className="flex flex-wrap gap-3">
        {value.map((image) => (
          <figure
            key={image.storage_path}
            className="group relative size-24 overflow-hidden rounded-xl border border-border bg-muted"
          >
            <img
              src={image.previewUrl}
              alt={image.file_name}
              className="size-full object-cover"
              loading="lazy"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={busy}
              aria-label={`Remove ${image.file_name}`}
              onClick={() => void remove(image)}
              className="absolute right-1 top-1 size-6 rounded-full bg-background/90 p-1 text-foreground sm:opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
            >
              <X className="size-3.5" />
            </Button>
          </figure>
        ))}

        <Button
          type="button"
          variant="outline"
          onClick={() => inputRef.current?.click()}
          disabled={busy || value.length >= MAX_FILES}
          className="flex size-24 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-input text-xs text-muted-foreground transition-colors hover:border-ring hover:text-foreground disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
          {busy ? "Uploading" : "Add image"}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        PNG, JPG, WEBP, GIF or AVIF up to 8 MB. Stored privately and linked to this campaign only.
      </p>
      {value.length > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy || value.length >= MAX_FILES}
          onClick={() => inputRef.current?.click()}
        >
          Add images
        </Button>
      )}
    </div>
  );
}
