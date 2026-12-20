export type AdminInternalDocument = {
  id: string;
  title: string;
  titleEn: string;
  content: string;
};

export type AdminInternalDocumentsResponse = {
  documents: AdminInternalDocument[];
};
