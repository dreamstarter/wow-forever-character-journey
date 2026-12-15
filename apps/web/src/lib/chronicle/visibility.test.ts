import { describe, expect, it } from "vitest";
import { canViewCanonicalChronicle, canViewShareChronicle } from "./visibility";

describe("Chronicle visibility & public slug gating", () => {
  const ownerId = "11111111-1111-4111-8111-111111111111";
  const strangerId = "22222222-2222-4222-8222-222222222222";

  it("allows owner to view canonical route regardless of public/verified flags", () => {
    expect(
      canViewCanonicalChronicle(
        { userId: ownerId, isPublic: false, bnetVerifiedOwner: false },
        ownerId,
      ),
    ).toEqual({ allowed: true, isOwner: true });
  });

  it("denies spectators on canonical route when private or unverified", () => {
    expect(
      canViewCanonicalChronicle(
        { userId: ownerId, isPublic: false, bnetVerifiedOwner: true },
        null,
      ),
    ).toEqual({ allowed: false, isOwner: false });

    expect(
      canViewCanonicalChronicle(
        { userId: ownerId, isPublic: true, bnetVerifiedOwner: false },
        strangerId,
      ),
    ).toEqual({ allowed: false, isOwner: false });
  });

  it("allows spectators on canonical route only when both isPublic and bnetVerifiedOwner are true", () => {
    expect(
      canViewCanonicalChronicle(
        { userId: ownerId, isPublic: true, bnetVerifiedOwner: true },
        null,
      ),
    ).toEqual({ allowed: true, isOwner: false });

    expect(
      canViewCanonicalChronicle(
        { userId: ownerId, isPublic: true, bnetVerifiedOwner: true },
        strangerId,
      ),
    ).toEqual({ allowed: true, isOwner: false });
  });

  it("allows share_id spectators for unverified public characters, while blocking private ones", () => {
    expect(
      canViewShareChronicle(
        { userId: ownerId, isPublic: true, bnetVerifiedOwner: false },
        null,
      ),
    ).toEqual({ allowed: true, isOwner: false });

    expect(
      canViewShareChronicle(
        { userId: ownerId, isPublic: false, bnetVerifiedOwner: true },
        strangerId,
      ),
    ).toEqual({ allowed: false, isOwner: false });

    expect(
      canViewShareChronicle(
        { userId: ownerId, isPublic: false, bnetVerifiedOwner: false },
        ownerId,
      ),
    ).toEqual({ allowed: true, isOwner: true });
  });
});
