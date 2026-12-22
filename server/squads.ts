import type { Team, PlayerRole } from '../shared/host.ts'

// Editable starter XIs and reserves. Sources and selection date in docs/ROSTERS.md.
function squad(name: string, code: string, rows: string): Team {
  const role: Record<string, PlayerRole> = { B: 'Batter', W: 'Keeper', A: 'Allrounder', P: 'Bowler' }
  const entries = rows.split('|').map((x) => [x.slice(1), role[x[0]]])
  return { name, code, players: entries.map((x) => x[0]), roles: Object.fromEntries(entries) }
}
export const squads = [
  squad(
    'India',
    'IND',
    'BAbhishek Sharma|WSanju Samson|BTilak Varma|BSuryakumar Yadav|BRinku Singh|AHardik Pandya|AAxar Patel|AShivam Dube|PJasprit Bumrah|PArshdeep Singh|PVarun Chakaravarthy|WIshan Kishan|PMohammed Siraj|PKuldeep Yadav|AWashington Sundar',
  ),
  squad(
    'England',
    'ENG',
    'WPhil Salt|WJos Buttler|BBen Duckett|BHarry Brook|AJacob Bethell|AWill Jacks|ASam Curran|ALiam Dawson|PJofra Archer|PAdil Rashid|PLuke Wood|WTom Banton|ARehan Ahmed|AJamie Overton|PJosh Tongue',
  ),
  squad(
    'Australia',
    'AUS',
    'BTravis Head|AMitchell Marsh|WJosh Inglis|ACameron Green|AGlenn Maxwell|BTim David|AMarcus Stoinis|PXavier Bartlett|PNathan Ellis|PAdam Zampa|PMatthew Kuhnemann|ACooper Connolly|PBen Dwarshuis|BSteve Smith|BMatthew Renshaw',
  ),
  squad(
    'New Zealand',
    'NZ',
    'BFinn Allen|WTim Seifert|WDevon Conway|BDaryl Mitchell|AGlenn Phillips|ARachin Ravindra|AMitchell Santner|AJames Neesham|PMatt Henry|PLockie Ferguson|PIsh Sodhi|BMark Chapman|PJacob Duffy|PKyle Jamieson|ACole McConchie',
  ),
  squad(
    'South Africa',
    'SA',
    'WQuinton de Kock|BAiden Markram|WRyan Rickelton|BDewald Brevis|BDavid Miller|BTristan Stubbs|AMarco Jansen|ACorbin Bosch|PKagiso Rabada|PKeshav Maharaj|PLungi Ngidi|AGeorge Linde|PKwena Maphaka|PAnrich Nortje|BJason Smith',
  ),
  squad(
    'Pakistan',
    'PAK',
    'BSahibzada Farhan|BSaim Ayub|BBabar Azam|BFakhar Zaman|ASalman Ali Agha|WUsman Khan|AShadab Khan|AMohammad Nawaz|PShaheen Shah Afridi|PNaseem Shah|PAbrar Ahmed|AFaheem Ashraf|WKhawaja Nafay|PMohammad Salman Mirza|PUsman Tariq',
  ),
  squad(
    'West Indies',
    'WI',
    'BBrandon King|WShai Hope|BShimron Hetmyer|BRovman Powell|BSherfane Rutherford|ARoston Chase|AJason Holder|ARomario Shepherd|PAkeal Hosein|PShamar Joseph|PGudakesh Motie|WJohnson Charles|AMatthew Forde|AQuentin Sampson|PJayden Seales',
  ),
  squad(
    'Bangladesh',
    'BAN',
    'BTanzid Hasan|BParvez Hossain Emon|WLitton Das|BSaif Hassan|BTawhid Hridoy|AShamim Hossain|WQuazi Nurul Hasan Sohan|AShak Mahedi Hasan|PRishad Hossain|PMustafizur Rahman|PTaskin Ahmed|PNasum Ahmed|PTanzim Hasan Sakib|AShaif Uddin|PShoriful Islam',
  ),
  squad(
    'Sri Lanka',
    'SL',
    'BPathum Nissanka|WKusal Mendis|WKusal Janith Perera|BCharith Asalanka|AKamindu Mendis|ADasun Shanaka|AWanindu Hasaranga|ADunith Wellalage|PMaheesh Theekshana|PDushmantha Chameera|PMatheesha Pathirana|WKamil Mishara|AJanith Liyanage|BPavan Rathnayake|PEshan Malinga',
  ),
  squad(
    'Afghanistan',
    'AFG',
    'WRahmanullah Gurbaz|BIbrahim Zadran|BSediqullah Atal|BDarwish Rasooli|AAzmatullah Omarzai|AMohammad Nabi|AGulbadin Naib|PRashid Khan|PNoor Ahmad|PFazalhaq Farooqi|PMujeeb Ur Rahman|PAbdullah Ahmadzai|WMohammad Ishaq Rahimi|AShahidullah Kamal|PZia Ur Rahman Sharifi',
  ),
]
