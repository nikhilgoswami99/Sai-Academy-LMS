import { redirect } from "next/navigation";
import { getTeacherContext } from "@/lib/auth/teacher";
import { ChangePasswordForm } from "./form";
export default async function ChangePasswordPage() {
 const context=await getTeacherContext();
 if(!context) redirect("/");
 if(!context.mustChangePassword) redirect("/teacher");
 return <ChangePasswordForm/>;
}
