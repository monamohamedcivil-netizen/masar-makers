"use server";

import { createClient } from "@/lib/supabase/server";

import { PROJECT_BUCKET } from "./constants";
import { deleteBunnyProjectVideo, isBunnyProjectVideo } from "./project-video";

export async function createSignedProjectUrl(
  storagePath: string | null,
) {
  if (!storagePath) return null;

  const supabase =
    await createClient();

  const { data, error } =
    await supabase.storage
      .from(PROJECT_BUCKET)
      .createSignedUrl(
        storagePath,
        60 * 60,
      );

  if (error) {
    return null;
  }

  return data.signedUrl;
}

export async function uploadProjectImage(
  storagePath: string,
  file: File,
) {
  const supabase =
    await createClient();

  const { error } =
    await supabase.storage
      .from(PROJECT_BUCKET)
      .upload(
        storagePath,
        file,
      );

  if (error) {
    throw error;
  }
}

export async function deleteProjectImage(
  storagePath: string,
) {
  const supabase =
    await createClient();

  await supabase.storage
    .from(PROJECT_BUCKET)
    .remove([storagePath]);
}
export async function uploadProjectVideo(
  storagePath: string,
  file: File,
) {
  const supabase = await createClient();
  const { error } = await supabase.storage
    .from(PROJECT_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (error) throw error;
}

export async function deleteProjectVideo(
  storagePath: string,
) {
  if (isBunnyProjectVideo(storagePath)) {
    await deleteBunnyProjectVideo(storagePath);
    return;
  }
  const supabase = await createClient();
  await supabase.storage
    .from(PROJECT_BUCKET)
    .remove([storagePath]);
}
