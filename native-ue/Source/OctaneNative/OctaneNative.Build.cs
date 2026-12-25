using UnrealBuildTool;
public class OctaneNative : ModuleRules {
    public OctaneNative(ReadOnlyTargetRules Target) : base(Target) {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new string[] {"Core","CoreUObject","Engine","RHI","InputCore","AudioMixer"});
        PrivateDependencyModuleNames.AddRange(new string[] {"Slate","SlateCore","Json"});
        PrivateIncludePathModuleNames.Add("TargetPlatform"); // only the description of a decoded sound
    }
}
