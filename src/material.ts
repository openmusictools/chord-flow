import {createTheme} from '@mui/material/styles'
export const themes=[false,true].map(light=>createTheme({
 direction:'rtl',palette:{mode:light?'light':'dark',primary:{main:light?'#6049d8':'#c2b6ff'},secondary:{main:light?'#00796c':'#65efd0'},background:{paper:light?'#fff':'#232235',default:light?'#f5f4fc':'#141321'}},
 typography:{fontFamily:'Heebo,Arial',button:{fontWeight:650,textTransform:'none',fontSize:15}},shape:{borderRadius:24},
 components:{MuiButton:{defaultProps:{disableElevation:true},styleOverrides:{root:{padding:'9px 17px'}}},MuiToggleButton:{styleOverrides:{root:{padding:'8px 15px','&.Mui-selected':{backgroundColor:'#6049d8',color:'#fff','&:hover':{backgroundColor:'#4e39b8'}}}}},MuiButtonBase:{styleOverrides:{root:{'&.Mui-focusVisible':{outline:'3px solid #159d8b',outlineOffset:2}}}}}
}))
