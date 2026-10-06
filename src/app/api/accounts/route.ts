import { NextResponse, type NextRequest } from "next/server";
import { createRequestClient } from "@/lib/supabase/request";
import { createServiceClient } from "@/lib/supabase/server";

async function authorize(request: NextRequest) {
  const caller = await createRequestClient(request);
  const {
    data: { user },
  } = await caller.auth.getUser();
  if (!user)
    return {
      response: NextResponse.json(
        { error: "Chưa đăng nhập." },
        { status: 401 },
      ),
    };
  const { data } = await caller.rpc("user_has_permission", {
    p_permission: "accounts.manage",
  });
  if (!data)
    return {
      response: NextResponse.json(
        { error: "Không có quyền quản lý tài khoản." },
        { status: 403 },
      ),
    };
  return { user };
}

async function wouldRemoveLastAdmin(
  admin: ReturnType<typeof createServiceClient>,
  userId: string,
  nextRoleId?: string,
  nextActive = true,
) {
  const [{ data: profiles }, { data: roles }] = await Promise.all([
    admin.from("profiles").select("id,role_id,is_active"),
    admin.from("roles").select("id,permissions"),
  ]);
  const roleMap = new Map(
    (roles || []).map((role) => [role.id, role.permissions as string[]]),
  );
  const current = profiles?.find((profile) => profile.id === userId);
  if (
    !current?.is_active ||
    !roleMap.get(current.role_id)?.includes("accounts.manage")
  )
    return false;
  const futureRole = nextRoleId || current.role_id;
  const stillAdmin =
    nextActive && roleMap.get(futureRole)?.includes("accounts.manage");
  if (stillAdmin) return false;
  const otherAdmins =
    profiles?.filter(
      (profile) =>
        profile.id !== userId &&
        profile.is_active &&
        roleMap.get(profile.role_id)?.includes("accounts.manage"),
    ) || [];
  return otherAdmins.length === 0;
}

export async function GET(request: NextRequest) {
  const guard = await authorize(request);
  if ("response" in guard) return guard.response;
  const page = Math.max(
    1,
    Number(request.nextUrl.searchParams.get("page")) || 1,
  );
  const perPage = [20, 50, 100].includes(
    Number(request.nextUrl.searchParams.get("size")),
  )
    ? Number(request.nextUrl.searchParams.get("size"))
    : 20;
  const supabase = createServiceClient();
  const [
    { data: userData, error },
    { data: profiles },
    { data: roles, error: roleError },
  ] = await Promise.all([
    supabase.auth.admin.listUsers({ page, perPage }),
    supabase
      .from("profiles")
      .select("id,display_name,is_active,role_id,roles(id,name)"),
    supabase.from("roles").select("id,name").order("name"),
  ]);
  if (error || roleError)
    return NextResponse.json(
      { error: error?.message || roleError?.message },
      { status: 500 },
    );
  const profileMap = new Map(
    (profiles || []).map((profile) => [profile.id, profile]),
  );
  const users = userData.users.map((user) => ({
    ...user,
    profile: profileMap.get(user.id) || null,
  }));
  return NextResponse.json({
    users,
    roles,
    page,
    size: perPage,
    hasMore: userData.users.length === perPage,
  });
}

export async function POST(request: NextRequest) {
  const guard = await authorize(request);
  if ("response" in guard) return guard.response;
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      display_name?: string;
      role_id?: string;
    };
    if (
      !body.email ||
      !body.password ||
      body.password.length < 8 ||
      !body.role_id
    )
      return NextResponse.json(
        { error: "Email, mật khẩu tối thiểu 8 ký tự và vai trò là bắt buộc." },
        { status: 400 },
      );
    const admin = createServiceClient();
    const { data: created, error } = await admin.auth.admin.createUser({
      email: body.email,
      password: body.password,
      email_confirm: true,
      app_metadata: { erp_managed: "true" },
      user_metadata: { display_name: body.display_name || "" },
    });
    if (error || !created.user)
      return NextResponse.json(
        { error: error?.message || "Không tạo được tài khoản." },
        { status: 400 },
      );
    const { error: profileError } = await admin
      .from("profiles")
      .upsert(
        {
          id: created.user.id,
          display_name: body.display_name || "",
          role_id: body.role_id,
          is_active: true,
        },
        { onConflict: "id" },
      )
      .select("id")
      .single();
    if (profileError) {
      const { error: cleanupError } = await admin.auth.admin.deleteUser(
        created.user.id,
      );
      const message = cleanupError
        ? `${profileError.message} Không thể xóa tài khoản Auth vừa tạo: ${cleanupError.message}`
        : profileError.message;
      return NextResponse.json({ error: message }, { status: 500 });
    }
    return NextResponse.json({ id: created.user.id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Yêu cầu không hợp lệ.",
      },
      { status: 400 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const guard = await authorize(request);
  if ("response" in guard) return guard.response;
  try {
    const body = (await request.json()) as {
      id: string;
      email?: string;
      password?: string;
      display_name?: string;
      role_id?: string;
      is_active?: boolean;
    };
    if (!body.id)
      return NextResponse.json(
        { error: "Thiếu mã tài khoản." },
        { status: 400 },
      );
    const admin = createServiceClient();
    if (body.id === guard.user.id && body.role_id)
      return NextResponse.json(
        { error: "Không thể tự đổi vai trò của tài khoản đang đăng nhập." },
        { status: 400 },
      );
    const userUpdate: { email?: string; password?: string } = {};
    if (body.email) userUpdate.email = body.email;
    if (body.password) {
      if (body.password.length < 8)
        return NextResponse.json(
          { error: "Mật khẩu phải có ít nhất 8 ký tự." },
          { status: 400 },
        );
      userUpdate.password = body.password;
    }
    if (Object.keys(userUpdate).length) {
      const { error } = await admin.auth.admin.updateUserById(
        body.id,
        userUpdate,
      );
      if (error)
        return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const profileUpdate: Record<string, unknown> = {};
    if (body.display_name !== undefined)
      profileUpdate.display_name = body.display_name;
    if (body.role_id) profileUpdate.role_id = body.role_id;
    if (body.is_active !== undefined) profileUpdate.is_active = body.is_active;
    if (Object.keys(profileUpdate).length) {
      const nextActive = body.is_active ?? true;
      if (await wouldRemoveLastAdmin(admin, body.id, body.role_id, nextActive))
        return NextResponse.json(
          { error: "Không thể loại bỏ quản trị viên hoạt động cuối cùng." },
          { status: 400 },
        );
      const { error } = await admin
        .from("profiles")
        .update(profileUpdate)
        .eq("id", body.id);
      if (error)
        return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Yêu cầu không hợp lệ.",
      },
      { status: 400 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await authorize(request);
  if ("response" in guard) return guard.response;
  const id = request.nextUrl.searchParams.get("id");
  if (!id)
    return NextResponse.json({ error: "Thiếu mã tài khoản." }, { status: 400 });
  if (id === guard.user.id)
    return NextResponse.json(
      { error: "Không thể xóa tài khoản đang đăng nhập." },
      { status: 400 },
    );
  const admin = createServiceClient();
  if (await wouldRemoveLastAdmin(admin, id, undefined, false))
    return NextResponse.json(
      { error: "Không thể xóa quản trị viên hoạt động cuối cùng." },
      { status: 400 },
    );
  const { error } = await admin.auth.admin.deleteUser(id);
  return error
    ? NextResponse.json({ error: error.message }, { status: 400 })
    : NextResponse.json({ ok: true });
}

