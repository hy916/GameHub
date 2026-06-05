import React from "react";
import Svg, { Circle, Path, Polygon, Rect } from "react-native-svg";

function DogPlaceholder({ size = 28, color = "#fff", accent = "#FBCA82", variant = 1 }) {
  const shape = variant % 6;

  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Circle cx="32" cy="32" r="28" fill="rgba(255,255,255,0.12)" />
      {shape === 0 && <Circle cx="32" cy="32" r="18" fill={color} />}
      {shape === 1 && <Rect x="14" y="14" width="36" height="36" rx="10" fill={color} />}
      {shape === 2 && <Polygon points="32,8 56,32 32,56 8,32" fill={color} />}
      {shape === 3 && <Path d="M32 8l7 17h17L42 36l5 18-15-10-15 10 5-18L8 25h17z" fill={color} />}
      {shape === 4 && <Path d="M14 45L32 10l18 35H14z" fill={color} />}
      {shape === 5 && <Path d="M18 46c2-18 10-30 14-34 4 4 12 16 14 34H18z" fill={color} />}
      <Circle cx="25" cy="28" r="4" fill="#111827" />
      <Circle cx="39" cy="28" r="4" fill="#111827" />
      <Path d="M25 42c5 4 9 4 14 0" stroke={accent} strokeWidth="4" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

// Replace Icon01-Icon70 with final react-native-svg JSX later.
export function Icon01(props) { return <DogPlaceholder {...props} variant={1} />; }
export function Icon02(props) { return <DogPlaceholder {...props} variant={2} />; }
export function Icon03(props) { return <DogPlaceholder {...props} variant={3} />; }
export function Icon04(props) { return <DogPlaceholder {...props} variant={4} />; }
export function Icon05(props) { return <DogPlaceholder {...props} variant={5} />; }
export function Icon06(props) { return <DogPlaceholder {...props} variant={6} />; }
export function Icon07(props) { return <DogPlaceholder {...props} variant={7} />; }
export function Icon08(props) { return <DogPlaceholder {...props} variant={8} />; }
export function Icon09(props) { return <DogPlaceholder {...props} variant={9} />; }
export function Icon10(props) { return <DogPlaceholder {...props} variant={10} />; }
export function Icon11(props) { return <DogPlaceholder {...props} variant={11} />; }
export function Icon12(props) { return <DogPlaceholder {...props} variant={12} />; }
export function Icon13(props) { return <DogPlaceholder {...props} variant={13} />; }
export function Icon14(props) { return <DogPlaceholder {...props} variant={14} />; }
export function Icon15(props) { return <DogPlaceholder {...props} variant={15} />; }
export function Icon16(props) { return <DogPlaceholder {...props} variant={16} />; }
export function Icon17(props) { return <DogPlaceholder {...props} variant={17} />; }
export function Icon18(props) { return <DogPlaceholder {...props} variant={18} />; }
export function Icon19(props) { return <DogPlaceholder {...props} variant={19} />; }
export function Icon20(props) { return <DogPlaceholder {...props} variant={20} />; }
export function Icon21(props) { return <DogPlaceholder {...props} variant={21} />; }
export function Icon22(props) { return <DogPlaceholder {...props} variant={22} />; }
export function Icon23(props) { return <DogPlaceholder {...props} variant={23} />; }
export function Icon24(props) { return <DogPlaceholder {...props} variant={24} />; }
export function Icon25(props) { return <DogPlaceholder {...props} variant={25} />; }
export function Icon26(props) { return <DogPlaceholder {...props} variant={26} />; }
export function Icon27(props) { return <DogPlaceholder {...props} variant={27} />; }
export function Icon28(props) { return <DogPlaceholder {...props} variant={28} />; }
export function Icon29(props) { return <DogPlaceholder {...props} variant={29} />; }
export function Icon30(props) { return <DogPlaceholder {...props} variant={30} />; }
export function Icon31(props) { return <DogPlaceholder {...props} variant={31} />; }
export function Icon32(props) { return <DogPlaceholder {...props} variant={32} />; }
export function Icon33(props) { return <DogPlaceholder {...props} variant={33} />; }
export function Icon34(props) { return <DogPlaceholder {...props} variant={34} />; }
export function Icon35(props) { return <DogPlaceholder {...props} variant={35} />; }
export function Icon36(props) { return <DogPlaceholder {...props} variant={36} />; }
export function Icon37(props) { return <DogPlaceholder {...props} variant={37} />; }
export function Icon38(props) { return <DogPlaceholder {...props} variant={38} />; }
export function Icon39(props) { return <DogPlaceholder {...props} variant={39} />; }
export function Icon40(props) { return <DogPlaceholder {...props} variant={40} />; }
export function Icon41(props) { return <DogPlaceholder {...props} variant={41} />; }
export function Icon42(props) { return <DogPlaceholder {...props} variant={42} />; }
export function Icon43(props) { return <DogPlaceholder {...props} variant={43} />; }
export function Icon44(props) { return <DogPlaceholder {...props} variant={44} />; }
export function Icon45(props) { return <DogPlaceholder {...props} variant={45} />; }
export function Icon46(props) { return <DogPlaceholder {...props} variant={46} />; }
export function Icon47(props) { return <DogPlaceholder {...props} variant={47} />; }
export function Icon48(props) { return <DogPlaceholder {...props} variant={48} />; }
export function Icon49(props) { return <DogPlaceholder {...props} variant={49} />; }
export function Icon50(props) { return <DogPlaceholder {...props} variant={50} />; }
export function Icon51(props) { return <DogPlaceholder {...props} variant={51} />; }
export function Icon52(props) { return <DogPlaceholder {...props} variant={52} />; }
export function Icon53(props) { return <DogPlaceholder {...props} variant={53} />; }
export function Icon54(props) { return <DogPlaceholder {...props} variant={54} />; }
export function Icon55(props) { return <DogPlaceholder {...props} variant={55} />; }
export function Icon56(props) { return <DogPlaceholder {...props} variant={56} />; }
export function Icon57(props) { return <DogPlaceholder {...props} variant={57} />; }
export function Icon58(props) { return <DogPlaceholder {...props} variant={58} />; }
export function Icon59(props) { return <DogPlaceholder {...props} variant={59} />; }
export function Icon60(props) { return <DogPlaceholder {...props} variant={60} />; }
export function Icon61(props) { return <DogPlaceholder {...props} variant={61} />; }
export function Icon62(props) { return <DogPlaceholder {...props} variant={62} />; }
export function Icon63(props) { return <DogPlaceholder {...props} variant={63} />; }
export function Icon64(props) { return <DogPlaceholder {...props} variant={64} />; }
export function Icon65(props) { return <DogPlaceholder {...props} variant={65} />; }
export function Icon66(props) { return <DogPlaceholder {...props} variant={66} />; }
export function Icon67(props) { return <DogPlaceholder {...props} variant={67} />; }
export function Icon68(props) { return <DogPlaceholder {...props} variant={68} />; }
export function Icon69(props) { return <DogPlaceholder {...props} variant={69} />; }
export function Icon70(props) { return <DogPlaceholder {...props} variant={70} />; }

export const DOGGODOG_SVG_ICONS = [
  Icon01, Icon02, Icon03, Icon04, Icon05, Icon06, Icon07, Icon08, Icon09, Icon10,
  Icon11, Icon12, Icon13, Icon14, Icon15, Icon16, Icon17, Icon18, Icon19, Icon20,
  Icon21, Icon22, Icon23, Icon24, Icon25, Icon26, Icon27, Icon28, Icon29, Icon30,
  Icon31, Icon32, Icon33, Icon34, Icon35, Icon36, Icon37, Icon38, Icon39, Icon40,
  Icon41, Icon42, Icon43, Icon44, Icon45, Icon46, Icon47, Icon48, Icon49, Icon50,
  Icon51, Icon52, Icon53, Icon54, Icon55, Icon56, Icon57, Icon58, Icon59, Icon60,
  Icon61, Icon62, Icon63, Icon64, Icon65, Icon66, Icon67, Icon68, Icon69, Icon70,
];
