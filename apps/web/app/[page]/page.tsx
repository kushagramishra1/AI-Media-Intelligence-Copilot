import Workspace from '../workspace'
export default async function Page({params}:{params:Promise<{page:string}>}){return <Workspace initial={(await params).page}/>}
