export interface OfficeRoom {
  id: string;
  block: "A" | "B" | "C" | "D";
  nameVi: string;
  nameEn: string;
  functionVi: string;
  functionEn: string;
  capacity: number;
  workPoints: number;
  groupColor: number;
}

export declare const OFFICE_BLOCK: Readonly<{
  A: "A";
  B: "B";
  C: "C";
  D: "D";
}>;

export declare const OFFICE_ROOMS: ReadonlyArray<Readonly<OfficeRoom>>;

export declare function getOfficeRoom(roomId: string): OfficeRoom | undefined;
export declare function getOfficeRoomsByBlock(block: "A" | "B" | "C" | "D"): OfficeRoom[];
