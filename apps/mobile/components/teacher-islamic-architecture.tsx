import Svg, {
  Circle,
  Ellipse,
  G,
  Path,
  Rect,
} from 'react-native-svg';

type TeacherIslamicArchitectureProps = {
  width?: number;
  height?: number;
};

export function TeacherIslamicArchitecture({
  width = 206,
  height = 132,
}: TeacherIslamicArchitectureProps) {
  return (
    <Svg width={width} height={height} viewBox="0 0 320 205">
      <G opacity={0.96}>
        <Path d="M0 182H320V205H0Z" fill="#063F36" opacity={0.38} />
        <Path d="M12 180V103H35V180Z" fill="#D9C47B" opacity={0.76} />
        <Path d="M9 104L23.5 84L38 104Z" fill="#E8DCA9" />
        <Path d="M18 84V63H29V84Z" fill="#D9C47B" />
        <Path d="M15 64L23.5 49L32 64Z" fill="#E8DCA9" />
        <Path d="M21 49V38H26V49Z" fill="#D9C47B" />
        <Circle cx="23.5" cy="34" r="3" fill="#F2D477" />
        <Path d="M289 180V96H309V180Z" fill="#D9C47B" opacity={0.7} />
        <Path d="M285 97L299 76L313 97Z" fill="#E8DCA9" />
        <Path d="M294 76V54H304V76Z" fill="#D9C47B" />
        <Path d="M291 55L299 41L307 55Z" fill="#E8DCA9" />
        <Circle cx="299" cy="37" r="3" fill="#F2D477" />

        <Path d="M43 180V127Q43 112 58 112H262Q277 112 277 127V180Z" fill="#087C68" opacity={0.92} />
        <Path d="M50 128H270" stroke="#E8DCA9" strokeWidth="2" opacity={0.65} />
        <Path d="M62 180V143Q62 128 77 128Q92 128 92 143V180Z" fill="#064C40" />
        <Path d="M112 180V143Q112 128 127 128Q142 128 142 143V180Z" fill="#064C40" />
        <Path d="M178 180V143Q178 128 193 128Q208 128 208 143V180Z" fill="#064C40" />
        <Path d="M228 180V143Q228 128 243 128Q258 128 258 143V180Z" fill="#064C40" />

        <Path d="M103 116C103 80 135 58 160 58C185 58 217 80 217 116Z" fill="#0E8B73" />
        <Path d="M111 116C111 84 139 66 160 66C181 66 209 84 209 116Z" fill="#0A705E" />
        <Path d="M157 61V46H163V61Z" fill="#D5A943" />
        <Path d="M160 35C154 41 156 46 160 49C164 46 166 41 160 35Z" fill="#F4D984" />
        <Path d="M116 116V100Q116 91 125 91Q134 91 134 100V116Z" fill="#E5D39B" opacity={0.92} />
        <Path d="M186 116V100Q186 91 195 91Q204 91 204 100V116Z" fill="#E5D39B" opacity={0.92} />

        <Path d="M143 180V151Q143 132 160 132Q177 132 177 151V180Z" fill="#D8C27B" />
        <Path d="M150 180V153Q150 139 160 139Q170 139 170 153V180Z" fill="#064C40" />
        <Rect x="42" y="178" width="236" height="5" rx="2.5" fill="#E6D69F" />
        <Path d="M50 124H270" stroke="#F3E5B7" strokeWidth="1.5" opacity={0.72} />

        <G opacity={0.25} stroke="#F2DB91" strokeWidth="1.2" fill="none">
          <Path d="M101 141L111 151L101 161L91 151Z" />
          <Path d="M219 141L229 151L219 161L209 151Z" />
          <Circle cx="160" cy="101" r="29" />
          <Circle cx="160" cy="101" r="22" />
        </G>
        <Ellipse cx="160" cy="187" rx="156" ry="7" fill="#D5A943" opacity={0.42} />
      </G>
    </Svg>
  );
}
