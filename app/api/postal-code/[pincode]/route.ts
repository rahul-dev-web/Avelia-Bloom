import { NextResponse } from "next/server";

type Props={params:Promise<{pincode:string}>};
const stateCodes:Record<string,string>={
  "Jammu and Kashmir":"01","Himachal Pradesh":"02","Punjab":"03","Chandigarh":"04","Uttarakhand":"05","Haryana":"06","Delhi":"07","Rajasthan":"08","Uttar Pradesh":"09","Bihar":"10","Sikkim":"11","Arunachal Pradesh":"12","Nagaland":"13","Manipur":"14","Mizoram":"15","Tripura":"16","Meghalaya":"17","Assam":"18","West Bengal":"19","Jharkhand":"20","Odisha":"21","Chhattisgarh":"22","Madhya Pradesh":"23","Gujarat":"24","Dadra and Nagar Haveli and Daman and Diu":"26","Maharashtra":"27","Karnataka":"29","Goa":"30","Lakshadweep":"31","Kerala":"32","Tamil Nadu":"33","Puducherry":"34","Andaman and Nicobar Islands":"35","Telangana":"36","Andhra Pradesh":"37","Ladakh":"38"
};
export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function GET(_request:Request,{params}:Props){
  const {pincode}=await params;
  if(!/^[1-9][0-9]{5}$/.test(pincode)) return NextResponse.json({error:"Enter a valid six-digit PIN code."},{status:400,headers:{"Cache-Control":"no-store"}});
  try{
    const response=await fetch("https://api.postalpincode.in/pincode/"+pincode,{cache:"no-store",signal:AbortSignal.timeout(7000)});
    if(!response.ok) throw new Error("Postal lookup failed");
    const result=await response.json() as Array<{Status?:string;PostOffice?:Array<{District?:string;State?:string}>}>;
    const office=result[0]?.PostOffice?.[0],state=office?.State?.trim()??"",city=office?.District?.trim()??"",stateCode=stateCodes[state];
    if(result[0]?.Status!=="Success"||!city||!stateCode) return NextResponse.json({error:"City and state could not be found for this PIN. Enter them manually."},{status:404,headers:{"Cache-Control":"no-store"}});
    return NextResponse.json({city,state,stateCode},{headers:{"Cache-Control":"no-store"}});
  }catch{return NextResponse.json({error:"PIN lookup is unavailable right now. Enter city and state manually."},{status:503,headers:{"Cache-Control":"no-store"}});}
}
